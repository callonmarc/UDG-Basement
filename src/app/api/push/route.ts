import { requireProfile } from "../../../lib/api";
import { bad, json, readBody, str } from "../../../lib/http";
import { dropPush, pushEndpoint, pushPublicKey, savePush } from "../../../lib/push";

export async function GET(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  return json({ key: await pushPublicKey() });
}

export async function POST(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  const body = await readBody(request);
  const endpoint = pushEndpoint(body.endpoint);
  const keys = (body.keys ?? {}) as Record<string, unknown>;
  const p256dh = str(keys.p256dh, 200);
  const auth = str(keys.auth, 100);
  if (!endpoint || !p256dh || !auth) return bad("This browser can't get notifications.");
  await savePush(ctx.profile.id, endpoint, p256dh, auth);
  return json({ ok: true });
}

export async function DELETE(request: Request) {
  const ctx = await requireProfile(request);
  if (ctx instanceof Response) return ctx;
  await dropPush(ctx.profile.id, str((await readBody(request)).endpoint, 1000));
  return json({ ok: true });
}
