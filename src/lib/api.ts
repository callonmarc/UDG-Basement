import { requireIdentity } from "../../cursor/identity";
import { json } from "./http";
import { findProfileByIdentity } from "./queries";
import { stageOf } from "./session";
import type { Profile } from "./types";
import type { VerifiedIdentity } from "../../cursor/identity";

export async function requireProfile(
  request: Request,
): Promise<{ identity: VerifiedIdentity; profile: Profile } | Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const profile = await findProfileByIdentity(identity.sub, stageOf(identity));
  if (!profile) return json({ error: "Finish setting up your account first.", needsSetup: true }, 403);
  return { identity, profile };
}
