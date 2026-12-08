import withSerwistInit from "@serwist/next";

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/field_monitor/sw.js",
  // Register only from the Field Monitor shell (see FieldMonitorSwRegister).
  register: false,
  scope: "/field_monitor/",
  disable: process.env.NODE_ENV === "development",
  additionalPrecacheEntries: [
    // Bump revision when shell routes change so offline nav gets fresh HTML.
    { url: "/field_monitor", revision: "fm-2" },
    { url: "/field_monitor/entries", revision: "fm-2" },
    { url: "/field_monitor/pending", revision: "fm-2" },
    { url: "/field_monitor/offline", revision: "fm-2" },
    { url: "/manifest.webmanifest", revision: "fm-2" },
  ],
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    domains: ["flippant-dove-713.convex.cloud"],
    unoptimized: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  experimental: {
    images: {
      unoptimized: true,
    },
  },
  webpack(config) {
    config.module.rules.push({
      test: /\.svg$/,
      use: ["@svgr/webpack"],
    });
    return config;
  },
  async headers() {
    return [
      {
        source: "/field_monitor/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Service-Worker-Allowed",
            value: "/field_monitor/",
          },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400",
          },
        ],
      },
      {
        source: "/track/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default withSerwist(nextConfig);
