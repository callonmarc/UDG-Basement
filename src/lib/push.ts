import webpush from "web-push";
import { PHONE, sendToPhones } from "./apns";
import { sql } from "./db";
import { unreadCounts } from "./messages";

type Keys = { publicKey: string; privateKey: string };
type Note = { title: string; body: string; url: string };

const cache = globalThis as unknown as { pushKeys?: Promise<Keys> };

/** Made once and kept in the database, so nobody has to set anything up. */
async function loadKeys(): Promise<Keys> {
  const read = () => sql<{ value: string }>(`select value from app_settings where key = 'push-keys'`);
  let rows = await read();
  if (!rows[0]) {
    await sql(`insert into app_settings (key, value) values ('push-keys', $1) on conflict (key) do nothing`, [
      JSON.stringify(webpush.generateVAPIDKeys()),
    ]);
    rows = await read();
  }
  return JSON.parse(rows[0].value) as Keys;
}

function pushKeys(): Promise<Keys> {
  cache.pushKeys ??= loadKeys().catch((error: unknown) => {
    cache.pushKeys = undefined;
    throw error;
  });
  return cache.pushKeys;
}

export async function pushPublicKey(): Promise<string> {
  return (await pushKeys()).publicKey;
}

const PUSH_HOSTS = [
  "fcm.googleapis.com",
  "push.apple.com",
  "push.services.mozilla.com",
  "notify.windows.com",
];

/** The server posts to this address, so only the browsers' own push services are allowed. */
export function pushEndpoint(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 1000) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.port !== "" || url.username !== "") return null;
    return PUSH_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`)) ? url.toString() : null;
  } catch {
    return null;
  }
}

export async function savePush(userId: string, endpoint: string, p256dh: string, auth: string): Promise<void> {
  await sql(
    `insert into push_subscriptions (endpoint, user_id, p256dh, auth) values ($1,$2,$3,$4)
     on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
    [endpoint, userId, p256dh, auth],
  );
}

export async function dropPush(userId: string, endpoint: string): Promise<void> {
  await sql(`delete from push_subscriptions where endpoint = $1 and user_id = $2`, [endpoint, userId]);
}

/** Best effort. A failed notification must never break the thing it was about. */
export async function notify(userId: string, note: Note): Promise<void> {
  try {
    const rows = await sql<{ endpoint: string; p256dh: string; auth: string }>(
      `select endpoint, p256dh, auth from push_subscriptions where user_id = $1 order by created_at desc limit 10`,
      [userId],
    );
    if (rows.length === 0) return;
    const short = { ...note, body: note.body.slice(0, 160) };
    const phones = rows.map((row) => row.endpoint).filter((endpoint) => endpoint.startsWith(PHONE));
    await Promise.all([tellPhones(userId, phones, short), tellBrowsers(rows.filter((row) => !row.endpoint.startsWith(PHONE)), short)]);
  } catch (error) {
    console.error("notify failed", error instanceof Error ? error.message : error);
  }
}

async function tellPhones(userId: string, phones: string[], note: Note): Promise<void> {
  if (phones.length === 0) return;
  const { activity, requests, messages } = await unreadCounts(userId);
  const gone = await sendToPhones(phones, note, activity + requests + messages);
  if (gone.length) await sql(`delete from push_subscriptions where endpoint = any($1)`, [gone]);
}

async function tellBrowsers(rows: { endpoint: string; p256dh: string; auth: string }[], note: Note): Promise<void> {
  if (rows.length === 0) return;
  const keys = await pushKeys();
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || "udg-basement.vercel.app";
  await Promise.all(
    rows.map(async (row) => {
      try {
        await webpush.sendNotification(
          { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
          JSON.stringify(note),
          { vapidDetails: { subject: `https://${host}`, ...keys }, TTL: 24 * 60 * 60, timeout: 8000 },
        );
      } catch (error) {
        const code = (error as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await sql(`delete from push_subscriptions where endpoint = $1`, [row.endpoint]);
      }
    }),
  );
}
