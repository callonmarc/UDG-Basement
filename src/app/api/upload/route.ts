import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { actorFromRequest } from "../../../lib/auth";
import { csrfOk } from "../../../lib/csrf";
import { json } from "../../../lib/http";
import { LOCAL_UPLOAD_DIR } from "../../../lib/local-files";
import { LIMITS, typesFor, type UploadKind } from "../../../lib/media";

function blobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim() || process.env.BLOB_STORE_ID?.trim());
}

export async function GET() {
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
  if (blobConfigured()) {
    return json({ error: "Use the blob uploader on this host." }, 400);
  }
  const form = await request.formData();
  const file = form.get("file");
  const kind = parseKind(form.get("kind"));
  if (!(file instanceof File)) return json({ error: "Pick a file." }, 400);
  if (!typesFor(kind).includes(file.type) && !nameMatches(file.name, kind)) {
    return json({ error: "That file type is not allowed." }, 400);
  }
  if (file.size > LIMITS[kind]) return json({ error: "File is too big." }, 400);
  const ext = extension(file.name, file.type);
  const name = `${kind}-${randomUUID()}${ext}`;
  await mkdir(LOCAL_UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(LOCAL_UPLOAD_DIR, name), Buffer.from(await file.arrayBuffer()));
  return json({ url: `/uploads/${name}` });
}

function parseKind(value: FormDataEntryValue | null): UploadKind {
  return value === "audio" || value === "image" || value === "video" ? value : "video";
}

function extension(filename: string, type: string) {
  const fromName = path.extname(filename).toLowerCase();
  if (fromName && fromName.length <= 8) return fromName;
  if (type === "video/mp4") return ".mp4";
  if (type === "audio/mpeg") return ".mp3";
  if (type === "image/jpeg") return ".jpg";
  if (type === "image/png") return ".png";
  return "";
}

function nameMatches(filename: string, kind: UploadKind) {
  const ext = path.extname(filename).toLowerCase();
  if (kind === "video") return [".mp4", ".webm", ".mov", ".m4v"].includes(ext);
  if (kind === "audio") return [".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg"].includes(ext);
  return [".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(ext);
}
