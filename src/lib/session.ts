import { cache } from "react";
import { actorFromCookies, profileForActor, type Actor } from "./auth";
import type { Profile, Viewer } from "./types";

/** The layout and the page both ask, so the answer is kept for the length of one page load. */
export const pageViewer = cache(async (): Promise<Viewer> => {
  const actor = await actorFromCookies();
  if (!actor) {
    return { signedIn: false, simulated: false, name: "", needsSetup: false, isAdmin: false, hasEmail: false, profile: null };
  }
  const profile = await profileForActor(actor);
  return toViewer(actor, profile);
});

export function toViewer(actor: Actor, profile: Profile | null): Viewer {
  return {
    signedIn: true,
    simulated: actor.simulated,
    name: actor.name,
    needsSetup: !profile || !profile.onboarded,
    isAdmin: actor.isAdmin,
    hasEmail: actor.hasEmail,
    profile,
  };
}

export function stageOf(identity: { stage?: string }): string {
  return identity.stage === "preview" ? "preview" : "production";
}
