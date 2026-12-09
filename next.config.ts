import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  cacheComponents:false,
  async rewrites() {
    return {
      beforeFiles: [
        // Serve the standalone JARVIS AI prototype at the root so it renders
        // directly inside the preview iframe (no redirect hop).
        { source: "/", destination: "/jarvis/index.html" },
        { source: "/jarvis", destination: "/jarvis/index.html" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  images: {
    unoptimized: process.env.NODE_ENV === 'development',
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'http',
        hostname: '**',
      },
    ],
  },
  // removing this will lead to preview issues within ideavo iframe.
  allowedDevOrigins: [
    '**.app',
    '**.dev',
    '**.ai',
    'e2b.app',
    '**.e2b.app',
    'agent37.app',
    '**.agent37.app',
    'on.boat.dev',
    '**.on.boat.dev',
  ],
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  turbopack: {
    rules: {
      "*.{jsx,tsx}": {
        condition: { not: 'foreign' },
        loaders: [require.resolve('@ideavo/webpack-tagger')],
      },
    },
  },
} as NextConfig;

export default nextConfig;
