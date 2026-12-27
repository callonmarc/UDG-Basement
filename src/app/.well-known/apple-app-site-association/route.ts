import { APP_ID } from "@/lib/apns";

/** Tells iPhones that links to this site open in the app. Apple reads it when somebody installs. */
export async function GET() {
  const team = process.env.APPLE_TEAM_ID?.trim();
  if (!team) return new Response(null, { status: 404 });
  const outside = ["/api/*", "/uploads/*", "/og", "/og/*", "/app", "/producers", "/admin"];
  return Response.json({
    applinks: {
      details: [{ appIDs: [`${team}.${APP_ID}`], components: [...outside.map((path) => ({ "/": path, exclude: true })), { "/": "/*" }] }],
    },
  });
}
