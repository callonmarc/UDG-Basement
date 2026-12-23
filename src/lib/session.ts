import { headers } from "next/headers";
import { getIdentity, requireIdentity } from "../../cursor/identity";
import type { VerifiedIdentity } from "../../cursor/identity";
import { findProfileByIdentity } from "./queries";
import type { Profile, Viewer } from "./types";

export async function pageIdentity() {
  return getIdentity(await headers());
}

export async function pageViewer(): Promise<Viewer> {
  const identity = await pageIdentity();
  if (!identity.verified) {
    return { signedIn: false, simulated: false, name: "", needsSetup: false, profile: null };
  }
  const profile = await findProfileByIdentity(identity.sub, identity.stage);
  return toViewer(identity, profile);
}

export async function requireUser(request: Request): Promise<VerifiedIdentity | Response> {
  return requireIdentity(request);
}

export function toViewer(identity: VerifiedIdentity, profile: Profile | null): Viewer {
  return {
    signedIn: true,
    simulated: identity.simulated,
    name: identity.name,
    needsSetup: !profile,
    profile,
  };
}

export function stageOf(identity: VerifiedIdentity): string {
  return identity.stage === "preview" ? "preview" : "production";
}
