import { after } from "next/server";
import { requireProfile } from "../../../../lib/api";
import { bad, json, readBody } from "../../../../lib/http";
import { notify } from "../../../../lib/push";
import { setInquiryStatus } from "../../../../lib/queries";
import { INQUIRY_STATUSES, type InquiryStatus } from "../../../../lib/types";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  const status = (await readBody(request)).status as InquiryStatus;
  if (!INQUIRY_STATUSES.includes(status)) return bad("Pick a status.");
  try {
    const news = await setInquiryStatus(id, ctx.profile.id, status);
    if (news && status !== "new") {
      after(() =>
        notify(news.userId, { title: news.listingTitle, body: `${ctx.profile.displayName} marked it ${status}.`, url: "/inbox" }),
      );
    }
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not update." }, 400);
  }
}
