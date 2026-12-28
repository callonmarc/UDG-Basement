/** Files in Cloudflare R2 are sent to one address and opened at another. Set when the site is built. */
const files = [process.env.R2_ENDPOINT, process.env.R2_PUBLIC_URL?.trim() || "https://files.udgbasement.com"]
  .map((link) => link?.trim())
  .filter(Boolean)
  .map((link) => (/^https?:\/\//i.test(link) ? link : `https://${link}`))
  .filter((link) => URL.canParse(link))
  .map((link) => new URL(link).origin)
  .join(" ");

/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob: https:",
      "font-src 'self'",
      `connect-src 'self' https://vercel.com https://blob.vercel-storage.com https://*.blob.vercel-storage.com https://*.public.blob.vercel-storage.com ${files}`,
      "frame-src https://www.youtube-nocookie.com https://www.youtube.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
  },
];

const nextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg", "sharp"],
  // Apps that make link previews read the page once and don't wait. These need the picture in the first piece.
  htmlLimitedBots:
    /[\w-]-Google|Google-[\w-]|Slurp|DuckDuckBot|tumblr|redditbot|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|meta-external|Instagram|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|TelegramBot|Snapchat|Pinterest|TikTok|Bytespider|Viber|Signal|Mastodon|Bluesky/i,
  // Going back to a tab you just had open shows it right away. The tabs are also loaded ahead of time, and "static" is how long those last.
  experimental: { staleTimes: { dynamic: 30, static: 300 } },
  devIndicators: { position: "bottom-right" },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};
export default nextConfig;
