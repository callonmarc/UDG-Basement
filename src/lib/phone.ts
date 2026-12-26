/** What somebody is holding, read off the browser's own description of itself. */
export type Phone = {
  os: "ios" | "android" | "other";
  tablet: boolean;
  /** The app whose built-in browser this is. Those can't add anything to a home screen. */
  inside: string;
  /** A button can open the real browser from here. Instagram and the rest of Meta's apps on iPhone ignore those links. */
  canLeave: boolean;
  browser: "safari" | "chrome" | "samsung" | "firefox" | "other";
  /** Safari moved its buttons in 26. */
  version: number;
};

const APPS: [RegExp, string][] = [
  [/Instagram/i, "Instagram"],
  [/BytedanceWebview|musical_ly|TikTok|\btrill/i, "TikTok"],
  [/Snapchat/i, "Snapchat"],
  [/\bBarcelona\b/, "Threads"],
  [/FBAN|FBAV|FB_IAB|FBIOS/, "Facebook"],
  [/Twitter/i, "X"],
  [/Discord/i, "Discord"],
];

/** iPads call themselves Macs, so having a touch screen is what tells them apart. */
export function readPhone(agent: string, touch = false): Phone {
  const mac = /Macintosh/.test(agent) && touch;
  const os = /iPhone|iPad|iPod/.test(agent) || mac ? "ios" : /Android/i.test(agent) ? "android" : "other";
  const tablet = mac || /iPad/.test(agent) || (os === "android" && !/Mobile/.test(agent));
  const app = os === "other" ? "" : (APPS.find(([sign]) => sign.test(agent))?.[1] ?? "");
  // Real browsers on iPhones all say Safari, and Android marks a page inside an app with wv.
  const hidden = os === "ios" ? !/Safari\//.test(agent) : os === "android" && /; wv\)/.test(agent);
  const browser =
    os === "ios"
      ? /CriOS/.test(agent)
        ? "chrome"
        : /FxiOS/.test(agent)
          ? "firefox"
          : /Version\//.test(agent) && !/EdgiOS|OPiOS|OPT\/|DuckDuckGo|GSA\/|Brave/.test(agent)
            ? "safari"
            : "other"
      : /SamsungBrowser/.test(agent)
        ? "samsung"
        : /Firefox/.test(agent)
          ? "firefox"
          : /Chrome\//.test(agent) && !/EdgA|OPR\//.test(agent)
            ? "chrome"
            : "other";
  const inside = app || (hidden ? "this app" : "");
  // The link that opens Safari came with iOS 17.
  const canLeave = os === "android" || (os === "ios" && !["Instagram", "Threads", "Facebook"].includes(inside) && Number(agent.match(/OS (\d+)_/)?.[1]) >= 17);
  return { os, tablet, inside, canLeave, browser, version: Number(agent.match(/Version\/(\d+)/)?.[1]) || 0 };
}

/** Opens the same page in the phone's real browser. Only some apps let it through. */
export function leaveLink(os: Phone["os"], host: string, path: string): string {
  return os === "android" ? `intent://${host}${path}#Intent;scheme=https;package=com.android.chrome;end` : `x-safari-https://${host}${path}`;
}
