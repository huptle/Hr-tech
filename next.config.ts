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
};

export default nextConfig;
