import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { actorFromRequest } from "../../../lib/auth";
import { csrfOk } from "../../../lib/csrf";
import { json } from "../../../lib/http";
import { LOCAL_UPLOAD_DIR } from "../../../lib/local-files";
import { LIMITS, type UploadKind } from "../../../lib/media";
import { r2On } from "../../../lib/r2";
import { clientKey, rateLimitStore } from "../../../lib/rate-limit";
import { sniffUpload } from "../../../lib/sniff";

function blobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim() || process.env.BLOB_STORE_ID?.trim());
}

export async function GET() {
  if (r2On()) return json({ mode: "r2", spare: blobConfigured() });
  if (blobConfigured()) return json({ mode: "blob" });
  if (process.env.VERCEL === "1") {
    return json({
      mode: "none",
      error: "Add a Blob store in Vercel (Storage → Blob), then Redeploy so uploads work.",
    });
  }
  return json({ mode: "local" });
}

export async function POST(request: Request) {
  if (!csrfOk(request)) return json({ error: "Bad request." }, 403);
  const actor = await actorFromRequest(request);
  if (!actor) return json({ error: "Sign in first." }, 401);
  if (!(await rateLimitStore(`upload:${actor.sub || clientKey(request)}`, 100, 60 * 60 * 1000))) {
    return json({ error: "Too many uploads. Try later." }, 429);
  }
  if (r2On() || blobConfigured()) {
    return json({ error: "Use the blob uploader on this host." }, 400);
  }
  const form = await request.formData();
  const file = form.get("file");
  const kind = parseKind(form.get("kind"));
  if (!(file instanceof File)) return json({ error: "Pick a file." }, 400);
  if (file.size > LIMITS[kind]) return json({ error: "File is too big." }, 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = sniffUpload(bytes, kind);
  if (!ext) return json({ error: "That file type is not allowed." }, 400);
  const name = `${kind}-${randomUUID()}${ext}`;
  await mkdir(LOCAL_UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(LOCAL_UPLOAD_DIR, name), Buffer.from(bytes));
  return json({ url: `/uploads/${name}` });
}

function parseKind(value: FormDataEntryValue | null): UploadKind {
  return value === "audio" || value === "image" || value === "video" ? value : "video";
}
