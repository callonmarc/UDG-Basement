import { after } from "next/server";
import { actorFromRequest } from "../../../lib/auth";
import { csrfOk } from "../../../lib/csrf";
import { json, readBody, str } from "../../../lib/http";
import { deleteFiles } from "../../../lib/leave";
import { adminResetLink } from "../../../lib/recover";
import { listReports, settleReport } from "../../../lib/reports";
import {
  deleteFeedbackTrack,
  deleteListing,
  deletePost,
  listAdminAccounts,
  recentAdminFeedback,
  recentAdminListings,
  recentAdminPosts,
  setAccountDisabled,
} from "../../../lib/queries";

async function requireAdmin(request: Request) {
  if (request.method !== "GET" && !csrfOk(request)) return json({ error: "Bad request." }, 403);
  const actor = await actorFromRequest(request);
  if (!actor) return json({ error: "Sign in first." }, 401);
  if (!actor.isAdmin || !actor.accountId) return json({ error: "Admins only." }, 403);
  return actor;
}

export async function GET(request: Request) {
  const actor = await requireAdmin(request);
  if (actor instanceof Response) return actor;
  return json({
    reports: await listReports(),
    accounts: await listAdminAccounts(),
    posts: await recentAdminPosts(),
    listings: await recentAdminListings(),
    feedback: await recentAdminFeedback(),
  });
}

export async function POST(request: Request) {
  const actor = await requireAdmin(request);
  if (actor instanceof Response) return actor;
  const body = await readBody(request);
  const action = str(body.action, 40);
  const id = str(body.id, 80);
  if (!id) return json({ error: "Missing id." }, 400);
  try {
    if (action === "resetLink") return json({ link: await adminResetLink(id, actor.accountId!) });
    let files: string[] = [];
    if (action === "deletePost") files = await deletePost(id, "", true);
    else if (action === "deleteListing") files = await deleteListing(id, "", true);
    else if (action === "deleteFeedback") files = await deleteFeedbackTrack(id, "", true);
    else if (action === "disableAccount") await setAccountDisabled(id, true, actor.accountId!);
    else if (action === "enableAccount") await setAccountDisabled(id, false, actor.accountId!);
    else if (action === "reportTakeDown") files = await settleReport(id, "takeDown", actor.accountId!);
    else if (action === "reportDisable") files = await settleReport(id, "disable", actor.accountId!);
    else if (action === "reportClose") files = await settleReport(id, "close", actor.accountId!);
    else return json({ error: "Unknown action." }, 400);
    after(() => deleteFiles(files));
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not update." }, 400);
  }
}
