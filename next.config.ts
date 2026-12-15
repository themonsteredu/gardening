import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: { "/api/florist": ["./public/assets/photoreal/*"] },
  reactStrictMode: true,
};

export default nextConfig;
