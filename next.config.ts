import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/school-survey": ["./public/assets/schools/*/front-reference.jpg"],
    "/api/florist": [
      "./public/assets/photoreal/*",
      "./public/assets/schools/boseong/garden/*.webp",
      "./public/assets/schools/bongsun/tour/*.webp",
    ],
  },
  reactStrictMode: true,
};

export default nextConfig;
