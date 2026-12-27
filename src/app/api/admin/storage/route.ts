import { actorFromRequest } from "../../../../lib/auth";
import { csrfOk } from "../../../../lib/csrf";
import { bad, json, readBody } from "../../../../lib/http";
import { checkStorage, clearLeftovers } from "../../../../lib/leave";

async function refused(request: Request): Promise<Response | null> {
  if (!csrfOk(request)) return bad("Bad request.", 403);
  const actor = await actorFromRequest(request);
  if (!actor) return bad("Sign in first.", 401);
  return actor.isAdmin && actor.accountId ? null : bad("Admins only.", 403);
}

/** Looks and doesn't touch. It's a POST because every look counts toward the storage plan's limits. */
export async function POST(request: Request) {
  const no = await refused(request);
  if (no) return no;
  try {
    return json(await checkStorage());
  } catch (error) {
    console.error("storage check failed", error instanceof Error ? error.message : error);
    return bad("Couldn't check the files. Try again.", 502);
  }
}

export async function DELETE(request: Request) {
  const no = await refused(request);
  if (no) return no;
  const { urls } = await readBody(request);
  if (!Array.isArray(urls) || !urls.every((url) => typeof url === "string")) return bad("Pick what to clear.");
  try {
    return json(await clearLeftovers(urls));
  } catch (error) {
    console.error("storage clear failed", error instanceof Error ? error.message : error);
    return bad("Couldn't clear them. Try again.", 502);
  }
}
