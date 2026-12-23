import { requireIdentity } from "../../../../cursor/identity";
import { json, readBody, str } from "../../../lib/http";
import { findProfileByIdentity, upsertProfile } from "../../../lib/queries";
import { stageOf, toViewer } from "../../../lib/session";
import { PAYOUT_METHODS, ROLES, type CreatorRole, type PayoutMethod } from "../../../lib/types";

export async function GET(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const profile = await findProfileByIdentity(identity.sub, stageOf(identity));
  return json(toViewer(identity, profile));
}

export async function POST(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const body = await readBody(request);
  const displayName = str(body.displayName, 40) || identity.name || "Artist";
  const username = str(body.username, 20);
  const role = ROLES.includes(body.role as CreatorRole) ? (body.role as CreatorRole) : "Artist";
  const payoutMethod = PAYOUT_METHODS.some((item) => item.id === body.payoutMethod)
    ? (body.payoutMethod as PayoutMethod)
    : "dm";
  const genres = Array.isArray(body.genres)
    ? body.genres.filter((g): g is string => typeof g === "string").map((g) => g.slice(0, 24)).slice(0, 8)
    : str(body.genres, 120)
        .split(",")
        .map((g) => g.trim())
        .filter(Boolean)
        .slice(0, 8);
  try {
    const existing = await findProfileByIdentity(identity.sub, stageOf(identity));
    const profile = await upsertProfile({
      identitySub: identity.sub,
      stage: stageOf(identity),
      username,
      displayName,
      role,
      bio: str(body.bio, 280),
      location: str(body.location, 80),
      genres,
      payoutMethod,
      payoutHandle: str(body.payoutHandle, 80),
      existing,
    });
    return json(toViewer(identity, profile));
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not save profile." }, 400);
  }
}
