import { after } from "next/server";
import { actorFromRequest, profileForActor } from "../../../lib/auth";
import { csrfOk } from "../../../lib/csrf";
import { json, readBody, str } from "../../../lib/http";
import { deleteFiles } from "../../../lib/leave";
import { mediaUrl, socialLink } from "../../../lib/media";
import { geocodePlace } from "../../../lib/geo";
import { upsertProfile } from "../../../lib/queries";
import { toViewer } from "../../../lib/session";
import { PAYOUT_METHODS, ROLES, type CreatorRole, type PayoutMethod } from "../../../lib/types";
import { refuseName, refuseWords } from "../../../lib/words";

export async function GET(request: Request) {
  const actor = await actorFromRequest(request);
  if (!actor) {
    return json({ signedIn: false, simulated: false, name: "", needsSetup: false, isAdmin: false, profile: null });
  }
  const profile = await profileForActor(actor);
  return json(toViewer(actor, profile));
}

export async function POST(request: Request) {
  if (!csrfOk(request)) return json({ error: "Bad request." }, 403);
  const actor = await actorFromRequest(request);
  if (!actor) return json({ error: "Sign in first." }, 401);
  const body = await readBody(request);
  const displayName = str(body.displayName, 40) || actor.name || "Artist";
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
  const bio = str(body.bio, 280);
  const refused = refuseWords(displayName, bio, str(body.location, 80), str(body.payoutHandle, 80), ...genres) || refuseName(username);
  if (refused) return json({ error: refused }, 400);
  try {
    const existing = await profileForActor(actor);
    const location = str(body.location, 80);
    const point =
      location && (location !== existing?.location || existing?.lat == null || existing?.lng == null)
        ? await geocodePlace(location)
        : null;
    const profile = await upsertProfile({
      identitySub: actor.sub,
      stage: actor.stage,
      username,
      displayName,
      role,
      bio,
      location,
      lat: point ? point.lat : location ? existing?.lat ?? null : null,
      lng: point ? point.lng : location ? existing?.lng ?? null : null,
      genres,
      payoutMethod,
      payoutHandle: str(body.payoutHandle, 80),
      avatarUrl: mediaUrl(body.avatarUrl) ?? "",
      bannerUrl: mediaUrl(body.bannerUrl) ?? "",
      onboarded: true,
      instagram: socialLink(body.instagram, "www.instagram.com"),
      tiktok: socialLink(body.tiktok, "www.tiktok.com"),
      youtube: socialLink(body.youtube, "www.youtube.com"),
      soundcloud: socialLink(body.soundcloud, "soundcloud.com"),
      xUrl: socialLink(body.xUrl, "x.com"),
      existing,
    });
    // The picture they had before isn't used anymore.
    const old = [existing?.avatarUrl, existing?.bannerUrl].filter((url): url is string => Boolean(url) && url !== profile.avatarUrl && url !== profile.bannerUrl);
    after(() => deleteFiles(old));
    return json(toViewer(actor, profile));
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not save profile." }, 400);
  }
}
