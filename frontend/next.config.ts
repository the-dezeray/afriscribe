import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  agentRules: false,
  devIndicators: false,
  ...(isDev
    ? {
        allowedDevOrigins: ["127.0.0.1", "localhost"],
        async rewrites() {
          return [
            {
              source: "/api/:path*",
              destination: "http://127.0.0.1:8000/api/:path*",
            },
          ];
        },
      }
    : {
        output: "export",
        trailingSlash: true,
      }),
};

export default nextConfig;
