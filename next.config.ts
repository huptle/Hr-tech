import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["@prisma/client", "prisma"],
  // NUI-1: open the new UI at /hrms-app
  async redirects() {
    return [
      { source: "/hrms-app", destination: "/hrms-app/index.html", permanent: false },
      { source: "/hrms-app/", destination: "/hrms-app/index.html", permanent: false },
    ];
  },
  // NUI-26: the new UI's pages always check for a newer version, so a deploy shows up without a hard refresh
  // (their scripts and styles carry ?v= in the address, so those can still be cached)
  async headers() {
    return [{ source: "/hrms-app/:page*.html", headers: [{ key: "Cache-Control", value: "no-cache" }] }];
  },
};

export default nextConfig;
