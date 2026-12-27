import { headers } from "next/headers";

/** The iPhone app adds this to the end of what its browser calls itself. */
export const APP_SIGN = /\bUDGApp\/\d/;

/** True when the page is being asked for by the iPhone app. */
export async function inApp(): Promise<boolean> {
  return APP_SIGN.test((await headers()).get("user-agent") ?? "");
}
