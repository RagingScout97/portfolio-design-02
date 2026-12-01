import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hide the dev-only route indicator ("N" badge). Errors still surface in dev.
  devIndicators: false,
};

export default nextConfig;
