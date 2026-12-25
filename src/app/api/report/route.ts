import { after } from "next/server";
import { requireProfile } from "../../../lib/api";
import { bad, json, readBody, str } from "../../../lib/http";
import { sendReport } from "../../../lib/reports";
import { REPORT_KINDS, REPORT_REASONS } from "../../../lib/types";

export async function POST(request: Request) {
  const ctx = await requireProfile(request, { name: "report", most: 30 });
  if (ctx instanceof Response) return ctx;
  const body = await readBody(request);
  const kind = REPORT_KINDS.find((item) => item === body.kind);
  const reason = REPORT_REASONS.find((item) => item === body.reason);
  const targetId = str(body.id, 80);
  if (!kind || !targetId) return bad("Can't report that.");
  if (!reason) return bad("Pick what's wrong with it.");
  try {
    after(await sendReport({ kind, targetId, reporterId: ctx.profile.id, reason, note: str(body.note, 500) }));
    return json({ ok: true });
  } catch (error) {
    return bad(error instanceof Error ? error.message : "Could not send it.");
  }
}
