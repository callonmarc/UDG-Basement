import { randomUUID } from "node:crypto";
import { actorFromRequest } from "../../../../lib/auth";
import { csrfOk } from "../../../../lib/csrf";
import { bad, json, readBody } from "../../../../lib/http";
import { endingFor, LIMITS, typesFor, type UploadKind } from "../../../../lib/media";
import { r2On, r2Ticket } from "../../../../lib/r2";
import { rateLimitStore } from "../../../../lib/rate-limit";

/** Says yes to one file, which then goes straight from the phone to Cloudflare. */
export async function POST(request: Request) {
  if (!csrfOk(request)) return bad("Bad request.", 403);
  const actor = await actorFromRequest(request);
  if (!actor) return bad("Sign in first.", 401);
  if (!r2On()) return bad("Cloudflare isn't set up yet.", 409);
  const { kind, type, size } = await readBody(request);
  if (kind !== "audio" && kind !== "image" && kind !== "video") return bad("Pick a file.");
  const kept: UploadKind = kind;
  if (typeof type !== "string" || !typesFor(kept).includes(type)) return bad("That file type is not allowed.");
  if (typeof size !== "number" || !Number.isInteger(size) || size < 1) return bad("That file is empty.");
  if (size > LIMITS[kept]) return bad(`That's over ${LIMITS[kept] / 1024 / 1024}mb.`);
  if (!(await rateLimitStore(`upload:${actor.sub}`, 100, 60 * 60 * 1000))) return bad("Too many uploads. Try later.", 429);
  return json(await r2Ticket(`${kept}-${randomUUID()}${endingFor(type)}`, type, size));
}
