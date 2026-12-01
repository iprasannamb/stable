
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server for the Docker image (see Dockerfile and docs/DEPLOY.md).
  output: "standalone",
  allowedDevOrigins: ["10.138.189.5"],

  devIndicators: { position: "bottom-right" },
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
