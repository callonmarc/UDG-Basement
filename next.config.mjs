/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  devIndicators: { position: "bottom-right" },
};
export default nextConfig;
