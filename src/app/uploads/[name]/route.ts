import { readFile } from "node:fs/promises";
import path from "node:path";
import { LOCAL_UPLOAD_DIR, safeUploadName } from "../../../lib/local-files";
import { guessType } from "../../../lib/media";

export async function GET(_request: Request, context: { params: Promise<{ name: string }> }) {
  const { name } = await context.params;
  const safe = safeUploadName(name);
  if (!safe) return new Response("Not found.", { status: 404 });
  try {
    const file = await readFile(path.join(LOCAL_UPLOAD_DIR, safe));
    return new Response(file, {
      headers: {
        "content-type": guessType(safe) || "application/octet-stream",
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Not found.", { status: 404 });
  }
}
