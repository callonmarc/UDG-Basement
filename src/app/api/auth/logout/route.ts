import { cookies } from "next/headers";
import { SESSION_COOKIE, sessionCookieOptions } from "../../../../lib/auth";
import { csrfOk } from "../../../../lib/csrf";
import { json } from "../../../../lib/http";
import { deleteSession } from "../../../../lib/queries";

export async function POST(request: Request) {
  if (!csrfOk(request)) return json({ error: "Bad request." }, 403);
  const jar = await cookies();
  const id = jar.get(SESSION_COOKIE)?.value;
  if (id) await deleteSession(id);
  jar.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  return json({ ok: true });
}
