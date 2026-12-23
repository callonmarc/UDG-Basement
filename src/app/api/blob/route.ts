import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { actorFromRequest } from "../../../lib/auth";
import { csrfOk } from "../../../lib/csrf";
import { json } from "../../../lib/http";
import { LIMITS, typesFor, type UploadKind } from "../../../lib/media";

export async function POST(request: Request) {
  if (!csrfOk(request)) return json({ error: "Bad request." }, 403);
  const actor = await actorFromRequest(request);
  if (!actor) return json({ error: "Sign in first." }, 401);
  const body = (await request.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (_pathname, clientPayload) => {
        const kind = parseKind(clientPayload);
        return {
          allowedContentTypes: typesFor(kind),
          maximumSizeInBytes: LIMITS[kind],
          addRandomSuffix: true,
        };
      },
    });
    return Response.json(result);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Upload failed." }, 400);
  }
}

function parseKind(payload: string | null): UploadKind {
  if (payload === "audio" || payload === "image" || payload === "video") return payload;
  return "video";
}
