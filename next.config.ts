import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    // Public demo mode: fictional meetings only, no Claude calls, nothing stored on the server.
    // On by default for Vercel builds, where the disk is read-only. The full app runs on your own computer.
    NEXT_PUBLIC_DEMO_MODE: process.env.NEXT_PUBLIC_DEMO_MODE ?? (process.env.VERCEL ? "true" : "false"),
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
