import type { NextConfig } from "next";

const csp = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

const nextConfig: NextConfig = {
  async headers() {
    return [
      // Pages get a per-request nonce policy from src/proxy.ts; this strict one covers the API.
      { source: "/api/:path*", headers: [{ key: "Content-Security-Policy", value: csp }] },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          ...(process.env.COOKIE_SECURE === "true" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
        ],
      },
    ];
  },
  // Every screen is per-user and per-factory, so pages render dynamically.
  serverExternalPackages: ["@libsql/client", "libsql"],
  poweredByHeader: false,
  // The deploy-time seed database and demo session key ship with the server bundle (see src/db/client.ts);
  // migrations are read at runtime by the optional demo bootstrap (instrumentation.ts).
  outputFileTracingIncludes: { "/**": ["./data/seed.db", "./data/session.key", "./drizzle/**/*"] },
  experimental: {
    // Clicking a link while it is still being fetched ahead can leave part of the page blank
    // (vercel/next.js issue 102906). Remove once a release fixes it.
    optimisticRouting: false,
    serverActions: { bodySizeLimit: "3mb" },
    // The build cache does not see Tailwind's source scan, so a warm cache can ship
    // stale CSS (new utility classes missing). Build cold; it costs a few seconds.
    turbopackFileSystemCacheForBuild: false,
  },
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
