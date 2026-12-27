import { AwsClient } from "aws4fetch";
import { filesHome, originOf } from "./media";

/** Songs, videos and pictures in Cloudflare R2. Off until its keys are set. See "Files" in README.md. */
function setup() {
  // Cloudflare shows this link with the bucket's name on the end in some places and not in others.
  const where = originOf(process.env.R2_ENDPOINT);
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  if (!where || !accessKeyId || !secretAccessKey) return null;
  const bucket = `${where}/${process.env.R2_BUCKET?.trim() || "udg-files"}`;
  return { bucket, aws: new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto", retries: 2 }) };
}

export const r2On = () => setup() !== null;

function need() {
  const r2 = setup();
  if (!r2) throw new Error("Cloudflare isn't set up yet.");
  return r2;
}

/** Phones keep a file for good, since it never changes. Cloudflare's copies go after 5 minutes, so deleting one really takes it down. */
const KEEP = "public, max-age=31536000, s-maxage=300, immutable";

export const r2Url = (key: string) => `${filesHome()}/${encodeURIComponent(key)}`;

export function r2Key(url: string): string | null {
  try {
    const at = new URL(url);
    return at.origin === filesHome() ? decodeURIComponent(at.pathname.slice(1)) || null : null;
  } catch {
    return null;
  }
}

/** Lets one phone save one file, of this exact size and type, for the next 10 minutes. */
export async function r2Ticket(key: string, type: string, size: number) {
  const { aws, bucket } = need();
  const headers = { "content-type": type, "cache-control": KEEP };
  const signed = await aws.sign(`${bucket}/${encodeURIComponent(key)}?X-Amz-Expires=600`, {
    method: "PUT",
    headers: { ...headers, "content-length": String(size) },
    aws: { signQuery: true, allHeaders: true },
  });
  return { put: signed.url, headers, url: r2Url(key) };
}

/** A link that saves the file under a name instead of playing it. */
export async function r2Download(key: string, title: string): Promise<string> {
  const { aws, bucket } = need();
  const ending = /\.[a-z0-9]{1,8}$/i.exec(key)?.[0] ?? "";
  const name = `${title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ").replace(/\s+/g, " ").trim() || "udg"}${ending}`;
  const plain = name.replace(/[^\x20-\x7e]/g, "_");
  const full = encodeURIComponent(name).replace(/['()*]/g, (mark) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`);
  const url = new URL(`${bucket}/${encodeURIComponent(key)}`);
  url.searchParams.set("X-Amz-Expires", "600");
  url.searchParams.set("response-content-disposition", `attachment; filename="${plain}"; filename*=UTF-8''${full}`);
  return (await aws.sign(url, { method: "GET", aws: { signQuery: true } })).url;
}

async function said(res: Response): Promise<Error> {
  const code = /<Code>(\w+)<\/Code>/.exec(await res.text().catch(() => ""))?.[1] ?? "";
  if (code === "NoSuchBucket") return new Error("Cloudflare doesn't have a bucket with that name.");
  if (res.status === 401 || res.status === 403) return new Error("Cloudflare said no to the keys. Check them in Vercel.");
  return new Error(`Cloudflare had a problem (${res.status}${code ? ` ${code}` : ""}).`);
}

/** Goes through a ticket like the phones do. Signing the file itself makes it go out without its size, and Cloudflare won't take that. */
export async function r2Save(key: string, bytes: ArrayBuffer, type: string): Promise<void> {
  const ticket = await r2Ticket(key, type, bytes.byteLength);
  const res = await fetch(ticket.put, { method: "PUT", headers: ticket.headers, body: bytes, cache: "no-store", signal: AbortSignal.timeout(40_000) });
  if (!res.ok) throw await said(res);
}

export async function r2Delete(keys: string[]): Promise<void> {
  const { aws, bucket } = need();
  for (let i = 0; i < keys.length; i += 10) {
    await Promise.all(
      keys.slice(i, i + 10).map(async (key) => {
        const res = await aws.fetch(`${bucket}/${encodeURIComponent(key)}`, { method: "DELETE" });
        if (!res.ok && res.status !== 404) throw await said(res);
      }),
    );
  }
}

const plainText = (xml: string) => xml.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&");
const part = (xml: string, name: string) => plainText(new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml)?.[1] ?? "");

export async function r2List(): Promise<{ url: string; name: string; size: number; at: string }[]> {
  const { aws, bucket } = need();
  const all: { url: string; name: string; size: number; at: string }[] = [];
  let next = "";
  do {
    const url = new URL(bucket);
    url.searchParams.set("list-type", "2");
    if (next) url.searchParams.set("continuation-token", next);
    const res = await aws.fetch(url);
    if (!res.ok) throw await said(res);
    const xml = await res.text();
    for (const [, item] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const name = part(item, "Key");
      all.push({ url: r2Url(name), name, size: Number(part(item, "Size")), at: part(item, "LastModified") });
    }
    next = part(xml, "IsTruncated") === "true" ? part(xml, "NextContinuationToken") : "";
  } while (next);
  return all;
}
