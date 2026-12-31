import type { NextConfig } from "next";

const backendOrigin = (
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3000"
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  reactCompiler: true,
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${backendOrigin}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
