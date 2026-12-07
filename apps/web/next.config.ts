import { withInternationalization } from "better-intl/next";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Pages are dynamic only because they read the locale cookie, and hold no
  // private data (that lives client-side behind the API). Next's default
  // for dynamic pages, no-store, keeps them out of the back/forward cache;
  // no-cache still revalidates every load but lets Back restore instantly.
  async headers() {
    return [
      {
        source: "/((?!_next/).*)",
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
