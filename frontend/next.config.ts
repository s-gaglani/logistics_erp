import type { NextConfig } from "next";

const backendOrigin = process.env.DJANGO_API_ORIGIN ?? "http://127.0.0.1:8000";

const config: NextConfig = {
  trailingSlash: true,
  async rewrites() {
    return [{
      source: "/api/:path*/",
      destination: `${backendOrigin}/api/:path*/`,
    }];
  },
};

export default config;
