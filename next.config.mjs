/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["exceljs", "postgres"],
  experimental: { serverActions: { bodySizeLimit: "20mb" } },
};
export default nextConfig;
