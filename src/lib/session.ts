import { actorFromCookies, profileForActor, type Actor } from "./auth";
import type { Profile, Viewer } from "./types";

export async function pageViewer(): Promise<Viewer> {
  const actor = await actorFromCookies();
  if (!actor) {
    return { signedIn: false, simulated: false, name: "", needsSetup: false, isAdmin: false, profile: null };
  }
  const profile = await profileForActor(actor);
  return toViewer(actor, profile);
}

export function toViewer(actor: Actor, profile: Profile | null): Viewer {
  return {
    signedIn: true,
    simulated: actor.simulated,
    name: actor.name,
    needsSetup: !profile || !profile.onboarded,
    isAdmin: actor.isAdmin,
    profile,
  };
}

export function stageOf(identity: { stage?: string }): string {
  return identity.stage === "preview" ? "preview" : "production";
}
