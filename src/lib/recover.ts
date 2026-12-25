import { createHash, randomBytes } from "node:crypto";
import { accountSub } from "./auth";
import { sql } from "./db";
import { sendEmail } from "./email";
import { slugifyUsername } from "./format";
import { rateLimitStore } from "./rate-limit";
import { siteUrl } from "./share";

const HOUR = 60 * 60 * 1000;
const hashOf = (text: string) => createHash("sha256").update(text).digest("hex");

/** A tidy address, or null if it can't be one. */
export function readEmail(value: unknown): string | null {
  const text = typeof value === "string" ? value.trim().toLowerCase() : "";
  return text.length <= 254 && /^[^\s@<>()[\]\\",;:]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+$/.test(text) ? text : null;
}

/** The address of the site comes from settings, never from the request, or a stranger could aim the link somewhere else. */
async function makeLink(accountId: string, kind: "reset" | "email", hours: number, email: string | null = null) {
  const token = randomBytes(32).toString("base64url");
  await sql(`delete from account_links where expires_at < now() or (account_id = $1 and kind = 'email' and $2 = 'email')`, [accountId, kind]);
  await sql(`insert into account_links (token_hash, account_id, kind, email, expires_at) values ($1, $2, $3, $4, $5)`, [
    hashOf(token),
    accountId,
    kind,
    email,
    new Date(Date.now() + hours * HOUR).toISOString(),
  ]);
  // After the # it stays in the browser and out of server logs.
  return `${siteUrl()}/${kind === "reset" ? "reset" : "email"}#${token}`;
}

/** Nobody's inbox gets flooded, whoever asks. */
const mayWrite = (email: string) => rateLimitStore(`mail:${hashOf(email).slice(0, 32)}`, 5, HOUR);

export async function accountEmail(accountId: string): Promise<{ email: string | null; waiting: string | null }> {
  const rows = await sql<{ email: string | null; waiting: string | null }>(
    `select a.email, (select l.email from account_links l where l.account_id = a.id and l.kind = 'email' and l.expires_at > now() limit 1) as waiting
     from accounts a where a.id = $1`,
    [accountId],
  );
  return rows[0] ?? { email: null, waiting: null };
}

/** Asks an address to say it belongs to this account. Nothing is saved on the account until it does. */
export async function askEmail(accountId: string, username: string, email: string) {
  if (!(await mayWrite(email))) return;
  const link = await makeLink(accountId, "email", 48, email);
  const taken = await sql<{ id: string }>(`select id from accounts where lower(email) = $1 and id <> $2`, [email, accountId]);
  if (taken[0]) {
    await sendEmail({
      to: email,
      subject: "this email is already on a UDG account",
      lines: [`somebody tried to add this email to @${username}, but it's already on another account. an email can only be on one.`],
      foot: "if that wasn't you, you don't have to do anything.",
    });
    return;
  }
  await sendEmail({
    to: email,
    subject: "is this your email?",
    lines: [`somebody added this email to @${username} on UDG. if that's you, tap below. it's how you get back in if you forget your password.`],
    button: { label: "yeah, that's me", href: link },
    foot: "not you? ignore this and nothing happens.",
  });
}

export async function confirmEmail(token: string): Promise<{ username: string } | "old" | "taken"> {
  const rows = await sql<{ account_id: string; email: string }>(
    `delete from account_links where token_hash = $1 and kind = 'email' and expires_at > now() returning account_id, email`,
    [hashOf(token)],
  );
  if (!rows[0]) return "old";
  const { account_id: id, email } = rows[0];
  const before = (await accountEmail(id)).email;
  try {
    const done = await sql<{ username: string }>(`update accounts set email = $2 where id = $1 and disabled_at is null returning username`, [id, email]);
    if (!done[0]) return "old";
    if (before && before !== email) {
      // Links sent to the old address stop working.
      await sql(`delete from account_links where account_id = $1 and kind = 'reset'`, [id]);
      await sendEmail({
        to: before,
        subject: "your UDG email changed",
        lines: [`@${done[0].username} uses a different email now, so this one can't get back in anymore.`],
        foot: `if that wasn't you, tell us right away: ${siteUrl()}/contact`,
      });
    }
    return { username: done[0].username };
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return "taken";
    throw error;
  }
}

export async function dropEmail(accountId: string) {
  await sql(`update accounts set email = null where id = $1`, [accountId]);
  await sql(`delete from account_links where account_id = $1`, [accountId]);
}

/** Says nothing back about whether the account exists or has an email. */
export async function sendReset(who: string) {
  const email = readEmail(who);
  const rows = await sql<{ id: string; username: string; email: string }>(
    `select id, username, email from accounts
     where email is not null and disabled_at is null and (lower(email) = $1 or lower(username) = $2)`,
    [email ?? "", email ? "" : slugifyUsername(who)],
  );
  const account = rows[0];
  if (!account || !(await mayWrite(account.email))) return;
  await sendEmail({
    to: account.email,
    subject: "pick a new UDG password",
    lines: [`somebody asked to reset the password for @${account.username}. if that's you, tap below. the link works once, for an hour.`],
    button: { label: "pick a new password", href: await makeLink(account.id, "reset", 1) },
    foot: "not you? ignore this. your password stays the same.",
  });
}

/** For somebody locked out with no email saved. The admin passes it on. */
export async function adminResetLink(accountId: string, actorAccountId: string): Promise<string> {
  if (accountId === actorAccountId) throw new Error("That's your own account.");
  const rows = await sql<{ disabled_at: unknown }>(`select disabled_at from accounts where id = $1`, [accountId]);
  if (!rows[0]) throw new Error("That account is gone.");
  if (rows[0].disabled_at) throw new Error("That account is disabled.");
  return makeLink(accountId, "reset", 24);
}

export async function resetWorks(token: string): Promise<string | null> {
  const rows = await sql<{ username: string }>(
    `select a.username from account_links l join accounts a on a.id = l.account_id
     where l.token_hash = $1 and l.kind = 'reset' and l.expires_at > now() and a.disabled_at is null`,
    [hashOf(token)],
  );
  return rows[0]?.username ?? null;
}

/** Changes the password and shuts everybody else out: other logins, other links, and phones getting their messages. */
export async function spendReset(token: string, passwordHash: string): Promise<{ id: string; username: string; email: string | null } | null> {
  const rows = await sql<{ id: string; username: string; email: string | null }>(
    `with used as (
       delete from account_links where token_hash = $1 and kind = 'reset' and expires_at > now() returning account_id
     )
     update accounts a set password_hash = $2 from used where a.id = used.account_id and a.disabled_at is null
     returning a.id, a.username, a.email`,
    [hashOf(token), passwordHash],
  );
  const account = rows[0];
  if (!account) return null;
  await sql(`delete from account_links where account_id = $1`, [account.id]);
  await sql(`delete from sessions where account_id = $1`, [account.id]);
  await sql(`delete from push_subscriptions where user_id in (select id from profiles where identity_sub = $1)`, [accountSub(account.id)]);
  return account;
}

export async function tellChanged(account: { username: string; email: string | null }) {
  if (!account.email) return;
  await sendEmail({
    to: account.email,
    subject: "your UDG password changed",
    lines: [`the password for @${account.username} just got changed, and everywhere else got logged out.`],
    foot: `if that wasn't you, tell us right away: ${siteUrl()}/contact`,
  });
}
