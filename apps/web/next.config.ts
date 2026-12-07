import { withInternationalization } from "better-intl/next";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Pages are dynamic only because they read the locale cookie, and hold no
  // private data (that lives client-side behind the API). Next's default
  // for dynamic pages, no-store, keeps them out of the back/forward cache;
  // no-cache still revalidates every load but lets Back restore instantly.
  // HTML documents only: RSC requests (missing `rsc`) and files (a dot in
  // the path) keep Next's own headers, so static prefetches stay CDN-cacheable.
  async headers() {
    return [
      {
        source: "/((?!_next/|.*\\.).*)",
        missing: [{ type: "header", key: "rsc" }],
        headers: [{ key: "Cache-Control", value: "private, no-cache" }],
      },
    ];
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

// Generates src/i18n/generated.ts from every t.ts under src/ (intl.config.ts),
// and watches them in dev.
export default withInternationalization(nextConfig);
