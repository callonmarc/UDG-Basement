import { readFile } from "node:fs/promises";
import path from "node:path";
import { LOCAL_UPLOAD_DIR, safeUploadName } from "../../../lib/local-files";
import { guessType } from "../../../lib/media";

function byteRange(header: string | null, size: number): { start: number; end: number } | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (!match) return null;
  let start = match[1] === "" ? Number.NaN : Number(match[1]);
  let end = match[2] === "" ? Number.NaN : Number(match[2]);
  if (Number.isNaN(start) && Number.isNaN(end)) return null;
  if (Number.isNaN(start)) {
    start = Math.max(0, size - end);
    end = size - 1;
  } else if (Number.isNaN(end)) {
    end = size - 1;
  }
  if (start < 0 || start >= size || end < start) return null;
  return { start, end: Math.min(end, size - 1) };
}

export async function GET(request: Request, context: { params: Promise<{ name: string }> }) {
  const { name } = await context.params;
  const safe = safeUploadName(name);
  if (!safe) return new Response("Not found.", { status: 404 });
  try {
    const file = await readFile(path.join(LOCAL_UPLOAD_DIR, safe));
    const type = guessType(safe) || "application/octet-stream";
    const size = file.byteLength;
    const range = byteRange(request.headers.get("range"), size);
    if (request.headers.has("range") && !range) {
      return new Response("Range not satisfiable.", {
        status: 416,
        headers: {
          "content-range": `bytes */${size}`,
          "accept-ranges": "bytes",
        },
      });
    }
    if (range) {
      const slice = file.subarray(range.start, range.end + 1);
      return new Response(slice, {
        status: 206,
        headers: {
          "content-type": type,
          "content-length": String(slice.byteLength),
          "content-range": `bytes ${range.start}-${range.end}/${size}`,
          "accept-ranges": "bytes",
          "cache-control": "public, max-age=31536000, immutable",
          "x-content-type-options": "nosniff",
          "content-security-policy": "default-src 'none'; media-src 'self'; img-src 'self'",
        },
      });
    }
    return new Response(file, {
      headers: {
        "content-type": type,
        "content-length": String(size),
        "accept-ranges": "bytes",
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; media-src 'self'; img-src 'self'",
      },
    });
  } catch {
    return new Response("Not found.", { status: 404 });
  }
}
