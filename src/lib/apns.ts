import { createPrivateKey, sign } from "node:crypto";
import { connect } from "node:http2";

/** The iPhone app's own name on Apple's side. */
export const APP_ID = "com.udgbasement.app";
const APPLE = "https://api.push.apple.com";

type Note = { title: string; body: string; url: string };

function settings() {
  const key = process.env.APNS_KEY?.trim().replace(/\\n/g, "\n");
  const keyId = process.env.APNS_KEY_ID?.trim();
  const team = process.env.APPLE_TEAM_ID?.trim();
  return key && keyId && team ? { key, keyId, team } : null;
}

export const apnsReady = () => settings() !== null;

/** Phones are kept in the same list as browsers, marked with this. */
export const PHONE = "apns:";

export function phoneEndpoint(token: unknown): string | null {
  return typeof token === "string" && /^[0-9a-f]{64,200}$/.test(token) ? PHONE + token : null;
}

const cache: { pass?: string; at: number } = { at: 0 };

/** Apple turns away passes older than an hour, and ones that change too often. */
function pass({ key, keyId, team }: NonNullable<ReturnType<typeof settings>>): string {
  if (cache.pass && Date.now() - cache.at < 40 * 60_000) return cache.pass;
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const words = `${part({ alg: "ES256", kid: keyId })}.${part({ iss: team, iat: Math.floor(Date.now() / 1000) })}`;
  const mark = sign("sha256", Buffer.from(words), { key: createPrivateKey(key), dsaEncoding: "ieee-p1363" });
  cache.pass = `${words}.${mark.toString("base64url")}`;
  cache.at = Date.now();
  return cache.pass;
}

/** Sends to every phone given and returns the ones that don't have the app anymore. */
export async function sendToPhones(endpoints: string[], note: Note, badge: number, host = APPLE): Promise<string[]> {
  const set = settings();
  if (!set || endpoints.length === 0) return [];
  const authorization = `bearer ${pass(set)}`;
  const body = JSON.stringify({
    aps: { alert: { title: note.title, body: note.body }, sound: "default", badge },
    url: note.url,
  });
  const line = connect(host);
  line.on("error", (error) => console.error("apple push failed", error.message));
  try {
    const gone = await Promise.all(
      endpoints.map(
        (endpoint) =>
          new Promise<string | null>((done) => {
            const ask = line.request({
              ":method": "POST",
              ":path": `/3/device/${endpoint.slice(PHONE.length)}`,
              authorization,
              "apns-topic": APP_ID,
              "apns-push-type": "alert",
              "apns-priority": "10",
              "apns-expiration": String(Math.floor(Date.now() / 1000) + 24 * 60 * 60),
            });
            let status = 0;
            let answer = "";
            ask.setEncoding("utf8");
            ask.setTimeout(8000, () => ask.close());
            ask.on("response", (head) => (status = Number(head[":status"])));
            ask.on("data", (piece: string) => (answer += piece));
            ask.on("error", () => done(null));
            ask.on("close", () => {
              const dead = status === 410 || /BadDeviceToken|DeviceTokenNotForTopic/.test(answer);
              if (status !== 200 && !dead) console.error("apple push failed", status, answer.slice(0, 200));
              done(dead ? endpoint : null);
            });
            ask.end(body);
          }),
      ),
    );
    return gone.filter((endpoint) => endpoint !== null);
  } finally {
    line.close();
  }
}
