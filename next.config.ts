import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/florist": [
      "./public/assets/photoreal/*",
      "./public/assets/schools/bongsun/tour/*.webp",
    ],
  },
  reactStrictMode: true,
};

export default nextConfig;
