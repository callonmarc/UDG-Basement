// Talks to App Store Connect before and after the app is sent. This log is public, so it never prints names, emails or keys.
import { sign } from "node:crypto";
import { appendFileSync } from "node:fs";

const APP = "com.udgbasement.app";
const API = process.env.ASC_URL || "https://api.appstoreconnect.apple.com";
const PAUSE = Number(process.env.ASC_PAUSE || 30_000);
const NEEDS = ["APPLE_TEAM_ID", "ASC_KEY_ID", "ASC_ISSUER_ID", "ASC_KEY"];

class Stop extends Error {}

function token() {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const text = `${part({ alg: "ES256", kid: process.env.ASC_KEY_ID.trim(), typ: "JWT" })}.${part({ iss: process.env.ASC_ISSUER_ID.trim(), iat: now - 30, exp: now + 900, aud: "appstoreconnect-v1" })}`;
  try {
    return `${text}.${sign("sha256", Buffer.from(text), { key: process.env.ASC_KEY.trim(), dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
  } catch {
    throw new Stop("ASC_KEY isn't a key. Paste everything in the .p8 file, with the BEGIN and END lines.");
  }
}

async function ask(path, body) {
  const res = await fetch(API + path, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${token()}`, "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  const code = data.errors?.[0]?.code ?? "";
  if (res.status === 401) throw new Stop("Apple said no to the key. Check ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY, and that all three are from the same team key.");
  if (code.includes("AGREEMENTS")) throw new Stop("Apple has a new agreement to accept. Sign in to developer.apple.com, accept it, then run this again.");
  if (res.status === 403) throw new Stop("The key isn't allowed to do this. It has to be made with Admin access.");
  throw Object.assign(new Error(`Apple had a problem (${res.status} ${code}).`), { status: res.status });
}

const link = (type, id) => ({ data: { type, id } });

/** The app's ID, with everything the app uses turned on. */
async function readyId() {
  const found = await ask(`/v1/bundleIds?filter[identifier]=${APP}&limit=200`);
  let id = found.data.find((item) => item.attributes.identifier === APP)?.id;
  if (!id) {
    id = (await ask("/v1/bundleIds", { data: { type: "bundleIds", attributes: { identifier: APP, name: "UDG", platform: "IOS" } } })).data.id;
    console.log(`added the ID ${APP}`);
  }
  const on = new Set((await ask(`/v1/bundleIds/${id}/bundleIdCapabilities`)).data.map((item) => item.attributes.capabilityType));
  for (const [capabilityType, name] of [["PUSH_NOTIFICATIONS", "Push Notifications"], ["ASSOCIATED_DOMAINS", "Associated Domains"]]) {
    if (on.has(capabilityType)) continue;
    await ask("/v1/bundleIdCapabilities", { data: { type: "bundleIdCapabilities", attributes: { capabilityType }, relationships: { bundleId: link("bundleIds", id) } } });
    console.log(`turned on ${name}`);
  }
}

async function findApp() {
  const app = (await ask(`/v1/apps?filter[bundleId]=${APP}`)).data.find((item) => item.attributes.bundleId === APP);
  if (!app) throw new Stop(`The app isn't in App Store Connect yet. Go to Apps, + and New App, and pick the ID ${APP}. Then run this again.`);
  return app.id;
}

async function check() {
  const missing = NEEDS.filter((name) => !process.env[name]?.trim());
  if (missing.length) throw new Stop(`Missing from GitHub's secrets: ${missing.join(", ")}.`);
  await readyId();
  await findApp();
  console.log("Apple's side is ready");
}

/** The account's owner gets every new build. Not worth failing over, since it can be done by hand. */
async function letOwnerIn(app) {
  const groups = (await ask(`/v1/apps/${app}/betaGroups?limit=200`)).data;
  let group = groups.find((item) => item.attributes.isInternalGroup)?.id;
  group ??= (await ask("/v1/betaGroups", { data: { type: "betaGroups", attributes: { name: "UDG", isInternalGroup: true, hasAccessToAllBuilds: true }, relationships: { app: link("apps", app) } } })).data.id;
  const owner = (await ask("/v1/users?filter[roles]=ACCOUNT_HOLDER")).data[0]?.attributes;
  if (!owner) throw new Error("no owner");
  const testers = (await ask(`/v1/betaGroups/${group}/betaTesters?limit=200`)).data;
  if (testers.some((item) => item.attributes.email?.toLowerCase() === owner.username.toLowerCase())) return;
  await ask("/v1/betaTesters", {
    data: { type: "betaTesters", attributes: { email: owner.username, firstName: owner.firstName, lastName: owner.lastName }, relationships: { betaGroups: { data: [{ type: "betaGroups", id: group }] } } },
  });
}

async function wait(build) {
  const app = await findApp();
  let state = "";
  for (let tries = 0; tries < 60 && !["VALID", "INVALID", "FAILED"].includes(state); tries += 1) {
    if (tries) await new Promise((done) => setTimeout(done, PAUSE));
    try {
      state = (await ask(`/v1/builds?filter[app]=${app}&filter[version]=${build}`)).data[0]?.attributes.processingState ?? "";
    } catch (problem) {
      if (problem instanceof Stop) throw problem;
    }
  }
  if (state === "INVALID" || state === "FAILED") throw new Stop("Apple turned this build down. They emailed the reason to the account's owner.");
  if (state !== "VALID") return say(`Sent build ${build}, but Apple's still getting it ready. It shows up in TestFlight when they're done.`);
  try {
    await letOwnerIn(app);
    say(`Build ${build} is ready. Open TestFlight on your phone.`);
  } catch {
    say(`Build ${build} is ready. In App Store Connect, open the app's TestFlight tab, add an internal testing group, and put yourself in it.`);
  }
}

function say(words) {
  console.log(words);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${words}\n`);
}

const [job, build] = process.argv.slice(2);
try {
  await (job === "wait" ? wait(build) : check());
} catch (problem) {
  say(problem instanceof Stop ? problem.message : `Couldn't finish. ${problem.message}`);
  process.exitCode = 1;
}
