import { actorFromRequest } from "../../../../lib/auth";
import { csrfOk } from "../../../../lib/csrf";
import { bad, json, readBody } from "../../../../lib/http";
import { checkStorage, clearLeftovers, deleteFiles, moveSome } from "../../../../lib/leave";

export const maxDuration = 60;

async function refused(request: Request): Promise<Response | null> {
  if (!csrfOk(request)) return bad("Bad request.", 403);
  const actor = await actorFromRequest(request);
  if (!actor) return bad("Sign in first.", 401);
  return actor.isAdmin && actor.accountId ? null : bad("Admins only.", 403);
}

const isLinks = (value: unknown): value is string[] => Array.isArray(value) && value.every((url) => typeof url === "string");

function failed(what: string, error: unknown) {
  console.error(what, error instanceof Error ? error.message : error);
  // Only the admin sees this, and it's how they find out which setting is wrong.
  return bad(error instanceof Error && error.message.startsWith("Cloudflare") ? error.message : `${what}. Try again.`, 502);
}

/** Looks and doesn't touch. It's a POST because every look counts toward the storage plan's limits. */
export async function POST(request: Request) {
  const no = await refused(request);
  if (no) return no;
  try {
    return json(await checkStorage());
  } catch (error) {
    return failed("Couldn't check the files", error);
  }
}

/** Copies the next few files to Cloudflare. The page asks again until there's none left. */
export async function PUT(request: Request) {
  const no = await refused(request);
  if (no) return no;
  const { skip } = await readBody(request);
  try {
    return json(await moveSome(isLinks(skip) ? skip : []));
  } catch (error) {
    return failed("Couldn't move the files", error);
  }
}

export async function DELETE(request: Request) {
  const no = await refused(request);
  if (no) return no;
  const { urls, tried } = await readBody(request);
  try {
    if (typeof tried === "string") {
      await deleteFiles([tried]);
      return json({ ok: true });
    }
    if (!isLinks(urls)) return bad("Pick what to clear.");
    return json(await clearLeftovers(urls));
  } catch (error) {
    return failed("Couldn't clear them", error);
  }
}
