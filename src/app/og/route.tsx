import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { accentOf, initials, money, youtubeId } from "@/lib/format";
import { LOCAL_UPLOAD_DIR, safeUploadName } from "@/lib/local-files";
import { mediaUrl } from "@/lib/media";
import { findProfileByUsername, getListing, listPosts } from "@/lib/queries";
import { short } from "@/lib/share";
import type { Profile } from "@/lib/types";

const PAINT = ["#ff4d8d", "#bf5af2", "#64d2ff", "#ff9f0a", "#32d74b", "#ffd60a", "#ff6b4a", "#0a84ff"];
const STAGE = "production";
const MOST_BYTES = 12 * 1024 * 1024;

const font = readFile(path.join(process.cwd(), "src/assets/inter-800.woff"));
const logo = readFile(path.join(process.cwd(), "public/logo.webp")).then((file) => sharp(file).png().toBuffer()).then((file) => `data:image/png;base64,${file.toString("base64")}`);

/** An uploaded picture, cropped to size. Only ever from our own storage, and only real photos. */
async function picture(url: string | null | undefined, width: number, height: number): Promise<string | null> {
  if (!url) return null;
  try {
    let bytes: Buffer;
    if (url.startsWith("/uploads/")) {
      const name = safeUploadName(url.slice("/uploads/".length));
      if (!name) return null;
      bytes = await readFile(path.join(LOCAL_UPLOAD_DIR, name));
    } else {
      if (!mediaUrl(url) && !/^https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/hqdefault\.jpg$/.test(url)) return null;
      const res = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: "error" });
      if (!res.ok || Number(res.headers.get("content-length") ?? 0) > MOST_BYTES) return null;
      bytes = Buffer.from(await res.arrayBuffer());
    }
    const kind = bytes.subarray(0, 12).toString("latin1");
    if (!(kind.startsWith("\xff\xd8\xff") || kind.startsWith("\x89PNG") || kind.startsWith("GIF8") || (kind.startsWith("RIFF") && kind.endsWith("WEBP")))) return null;
    const small = await sharp(bytes, { limitInputPixels: 60_000_000 }).rotate().resize(width, height, { fit: "cover", position: "attention" }).jpeg({ quality: 86 }).toBuffer();
    return `data:image/jpeg;base64,${small.toString("base64")}`;
  } catch {
    return null;
  }
}

function mix(text: string) {
  let seed = 2166136261;
  for (let i = 0; i < text.length; i += 1) seed = Math.imul(seed ^ text.charCodeAt(i), 16777619);
  return seed >>> 0;
}

/** White words with a colored letter here and there, like the app. */
function paintWords(text: string) {
  let seed = mix(text);
  let since = 3;
  return text.split(/\s+/).map((word) =>
    [...short(word, 22)].map((letter) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      since += 1;
      if (since <= 3 || seed / 4294967296 >= 0.34) return { letter, color: "#fff" };
      since = 0;
      return { letter, color: PAINT[(seed >>> 7) % PAINT.length] };
    }),
  );
}

/** `room` is how wide the longest word can get. */
function Words({ children: text, size: most, room = 1080 }: { children: string; size: number; room?: number }) {
  const longest = Math.min(22, Math.max(...text.split(/\s+/).map((word) => word.length)));
  const size = Math.min(most, Math.floor(room / (longest * 0.64)));
  return (
    <div style={{ display: "flex", flexWrap: "wrap", fontSize: size, lineHeight: 1.06, letterSpacing: size * -0.04, columnGap: size * 0.26 }}>
      {paintWords(text).map((word, i) => (
        <div key={i} style={{ display: "flex" }}>
          {word.map(({ letter, color }, j) => (
            <span key={j} style={{ color }}>
              {letter}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

function Face({ profile, src, size }: { profile: Profile; src: string | null; size: number }) {
  if (src) return <img src={src} alt="" width={size} height={size} style={{ borderRadius: size }} />;
  const color = accentOf(profile.avatarHue);
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: size, height: size, borderRadius: size, background: color, color: "#000", fontSize: size * 0.38 }}>
      {initials(profile.displayName)}
    </div>
  );
}

function barHeights(seed: string, height: number): number[] {
  let h = mix(seed);
  return Array.from({ length: 58 }, (_, i) => {
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    const swell = 0.45 + 0.55 * Math.sin((Math.PI * (i + 1.5)) / 60);
    return Math.max(8, Math.round(swell * (0.25 + ((h >>> 8) % 1000) / 1333) * height));
  });
}

function Wave({ seed, width, height }: { seed: string; width: number; height: number }) {
  const color = PAINT[mix(seed) % PAINT.length];
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width, height }}>
      {barHeights(seed, height).map((tall, i) => (
        <div key={i} style={{ width: 9, height: tall, borderRadius: 5, background: i < 21 ? color : "#3a3a3a" }} />
      ))}
    </div>
  );
}

const fit = (text: string, sizes: [number, number][]) => sizes.find(([most]) => text.length <= most)?.[1] ?? sizes[sizes.length - 1][1];

function Card({ mark, side, children }: { mark: string; side?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", width: 1200, height: 630, background: "#000", color: "#fff", fontFamily: "Inter" }}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, padding: "52px 60px 56px" }}>
        <img src={mark} alt="" width={218} height={86} />
        <div style={{ display: "flex", flexDirection: "column" }}>{children}</div>
      </div>
      {side}
    </div>
  );
}

const line = { display: "flex", alignItems: "center", gap: 18, fontSize: 34, color: "#b4b4b4", letterSpacing: -0.8 } as const;

async function clipCard(id: string, mark: string) {
  const post = (await listPosts(STAGE, null, undefined, undefined, false, undefined, { id }))[0];
  if (!post) return null;
  const yt = youtubeId(post.clipUrl ?? "");
  const [cover, face] = await Promise.all([
    picture(post.coverUrl || (yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : ""), 420, 630),
    picture(post.author.avatarUrl, 160, 160),
  ]);
  const words = short(post.body === "clip" ? post.song || "new clip" : post.body, 84);
  return (
    <Card mark={mark} side={cover ? <img src={cover} alt="" width={420} height={630} /> : null}>
      <Words size={fit(words, [[18, 104], [36, 80], [60, 64], [84, 54]])} room={cover ? 660 : 1080}>{words}</Words>
      <div style={{ ...line, marginTop: 34 }}>
        <Face profile={post.author} src={face} size={72} />
        {short(post.author.displayName, 26)}
      </div>
    </Card>
  );
}

async function beatCard(id: string, mark: string) {
  const item = await getListing(id, null);
  if (!item) return null;
  const face = await picture(item.author.avatarUrl, 160, 160);
  const title = short(item.title, 60);
  const facts = item.kind === "beat" ? [item.bpm ? `${item.bpm} bpm` : "", item.musicalKey ?? "", item.mood] : [item.genre, item.project === "offer" ? "offering" : "looking for"];
  return (
    <Card mark={mark}>
      <Words size={fit(title, [[16, 116], [32, 88], [60, 66]])}>{title}</Words>
      <div style={{ ...line, marginTop: 28 }}>
        <Face profile={item.author} src={face} size={64} />
        {short(item.author.displayName, 26)}
        {facts.filter(Boolean).map((fact) => (
          <span key={fact} style={{ color: "#777" }}>
            {fact}
          </span>
        ))}
        <span style={{ marginLeft: "auto", color: item.priceCents === null ? "#32d74b" : "#ffd60a", fontSize: 52 }}>{item.priceCents === null ? "free" : money(item.priceCents)}</span>
      </div>
      <div style={{ display: "flex", marginTop: 34 }}>
        <Wave seed={item.id} width={1080} height={130} />
      </div>
    </Card>
  );
}

async function songCard(id: string, mark: string) {
  const item = await getListing(id, null);
  if (item?.kind !== "song") return null;
  const [art, face] = await Promise.all([picture(item.coverUrl, 400, 400), picture(item.author.avatarUrl, 160, 160)]);
  const title = short(item.title, 60);
  return (
    <Card mark={mark}>
      <div style={{ display: "flex", alignItems: "center", gap: 48 }}>
        {art ? <img src={art} alt="" width={360} height={360} style={{ borderRadius: 24, objectFit: "cover" }} /> : null}
        <div style={{ display: "flex", flexDirection: "column", width: art ? 670 : 1080 }}>
          <Words size={fit(title, art ? [[12, 84], [28, 64], [60, 48]] : [[16, 116], [32, 88], [60, 66]])} room={art ? 670 : 1080}>{title}</Words>
          <div style={{ ...line, marginTop: 26 }}>
            <Face profile={item.author} src={face} size={64} />
            {short(item.author.displayName, 24)}
          </div>
        </div>
      </div>
      {art ? null : (
        <div style={{ display: "flex", marginTop: 34 }}>
          <Wave seed={item.id} width={1080} height={130} />
        </div>
      )}
    </Card>
  );
}

async function personCard(username: string, mark: string) {
  const user = await findProfileByUsername(username, STAGE);
  if (!user) return null;
  const [banner, face] = await Promise.all([picture(user.bannerUrl, 1200, 300), picture(user.avatarUrl, 460, 460)]);
  const name = short(user.displayName, 40);
  const color = PAINT[mix(user.id) % PAINT.length];
  return (
    <div style={{ display: "flex", position: "relative", width: 1200, height: 630, background: "#000", color: "#fff", fontFamily: "Inter" }}>
      {banner ? <img src={banner} alt="" width={1200} height={300} style={{ position: "absolute", top: 0, left: 0 }} /> : <div style={{ position: "absolute", top: 0, left: 0, width: 1200, height: 300, background: color }} />}
      <div style={{ display: "flex", position: "absolute", left: 60, top: 180, padding: 10, borderRadius: 300, background: "#000" }}>
        <Face profile={user} src={face} size={230} />
      </div>
      <div style={{ display: "flex", position: "absolute", right: 60, bottom: 56 }}>
        <img src={mark} alt="" width={218} height={86} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", position: "absolute", left: 60, bottom: 50, width: 800 }}>
        <Words size={fit(name, [[14, 88], [24, 64], [40, 46]])} room={800}>{name}</Words>
        <div style={{ ...line, marginTop: 14 }}>
          @{user.username}
          <span style={{ color: "#ffd60a" }}>{user.role}</span>
        </div>
      </div>
    </div>
  );
}

function producersCard(mark: string) {
  return (
    <Card mark={mark}>
      <div style={{ ...line, marginBottom: 16, color: "#32d74b" }}>producers</div>
      <Words size={96}>put your beats on here</Words>
      <div style={{ ...line, marginTop: 24 }}>sell them or give them away. you get paid direct, no cut.</div>
    </Card>
  );
}

function plainCard(mark: string) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 44, width: 1200, height: 630, background: "#000", fontFamily: "Inter" }}>
      <img src={mark} alt="" width={711} height={280} />
      <Words size={44}>beats, clips, features, real feedback</Words>
    </div>
  );
}

async function draw(card: React.ReactElement) {
  const image = new ImageResponse(card, { width: 1200, height: 630, fonts: [{ name: "Inter", data: Uint8Array.from(await font).buffer, weight: 800, style: "normal" }] });
  // Drawing happens while it's being read, so read it here where a problem can still be caught.
  return image.arrayBuffer();
}

/** The picture that shows up with a shared link. Everything on it can already be seen without an account. */
export async function GET(request: Request) {
  const ask = new URL(request.url).searchParams;
  const id = (name: string) => (ask.get(name) ?? "").slice(0, 80);
  const mark = await logo;
  let image: ArrayBuffer;
  try {
    const card = id("clip") ? await clipCard(id("clip"), mark) : id("beat") ? await beatCard(id("beat"), mark) : id("song") ? await songCard(id("song"), mark) : id("person") ? await personCard(id("person"), mark) : ask.has("producers") ? producersCard(mark) : null;
    image = await draw(card ?? plainCard(mark));
  } catch (error) {
    console.error("preview picture failed", error instanceof Error ? error.message : error);
    image = await draw(plainCard(mark));
  }
  return new Response(image, { headers: { "content-type": "image/png", "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" } });
}
