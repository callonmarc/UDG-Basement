import { cookies, headers } from "next/headers";
import { getIdentity } from "../../cursor/identity";
import { findProfileByIdentity, findSession } from "./queries";
import type { Profile } from "./types";

export const SESSION_COOKIE = "udg_session";
export const SESSION_DAYS = 30;
export const ACCOUNT_PREFIX = "acct:";

export type Actor = {
  sub: string;
  stage: string;
  name: string;
  simulated: boolean;
  accountId: string | null;
  isAdmin: boolean;
  hasEmail: boolean;
};

export function accountSub(accountId: string) {
  return ACCOUNT_PREFIX + accountId;
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: Boolean(process.env.CURSOR_APP_ID?.trim()) || process.env.VERCEL === "1",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}

export function cookieFrom(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

export async function actorFromSession(sessionId: string | undefined): Promise<Actor | null> {
  if (!sessionId) return null;
  const session = await findSession(sessionId);
  if (!session) return null;
  return {
    sub: accountSub(session.accountId),
    stage: "production",
    name: session.username,
    simulated: false,
    accountId: session.accountId,
    isAdmin: session.isAdmin,
    hasEmail: session.hasEmail,
  };
}

export async function actorFromRequest(request: Request): Promise<Actor | null> {
  const fromSession = await actorFromSession(cookieFrom(request, SESSION_COOKIE));
  if (fromSession) return fromSession;
  const identity = await getIdentity(request);
  if (!identity.verified || identity.kind !== "person") return null;
  return {
    sub: identity.sub,
    stage: identity.stage === "preview" ? "preview" : "production",
    name: identity.name,
    simulated: identity.simulated,
    accountId: null,
    isAdmin: false,
    hasEmail: false,
  };
}

export async function actorFromCookies(): Promise<Actor | null> {
  const jar = await cookies();
  const fromSession = await actorFromSession(jar.get(SESSION_COOKIE)?.value);
  if (fromSession) return fromSession;
  const identity = await getIdentity(await headers());
  if (!identity.verified || identity.kind !== "person") return null;
  return {
    sub: identity.sub,
    stage: identity.stage === "preview" ? "preview" : "production",
    name: identity.name,
    simulated: identity.simulated,
    accountId: null,
    isAdmin: false,
    hasEmail: false,
  };
}

export async function profileForActor(actor: Actor): Promise<Profile | null> {
  return findProfileByIdentity(actor.sub, actor.stage);
}
