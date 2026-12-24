import { actorFromRequest, profileForActor } from "./auth";
import { csrfOk } from "./csrf";
import { json } from "./http";
import { rateLimitStore } from "./rate-limit";
import type { Actor } from "./auth";
import type { Profile } from "./types";

export async function requireProfile(
  request: Request,
  /** Chatting has its own limit, so a busy chat doesn't stop anyone from posting. */
  limit: { name: string; most: number } = { name: "write", most: 80 },
): Promise<{ actor: Actor; profile: Profile } | Response> {
  if (request.method !== "GET" && request.method !== "HEAD" && !csrfOk(request)) {
    return json({ error: "Bad request." }, 403);
  }
  const actor = await actorFromRequest(request);
  if (!actor) return json({ error: "Sign in first." }, 401);
  if (request.method !== "GET" && request.method !== "HEAD") {
    if (!(await rateLimitStore(`${limit.name}:${actor.sub}`, limit.most, 10 * 60 * 1000))) {
      return json({ error: "Too many actions. Wait a few minutes." }, 429);
    }
  }
  const profile = await profileForActor(actor);
  if (!profile || !profile.onboarded) return json({ error: "Finish setting up your account first.", needsSetup: true }, 403);
  return { actor, profile };
}
