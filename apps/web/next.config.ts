import { withInternationalization } from "better-intl/next";
import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";

// Everything the app loads comes from its own origin (REST and the
// WebSocket go through the /api rewrite, ADR 0018), except GitHub avatars.
// Scripts keep 'unsafe-inline' because Next inlines its bootstrap and flight
// data; dropping it needs per-request nonces, which would make every page
// dynamic. The rest still blocks foreign scripts, plugins, <base> hijacks and
// form posts or fetches to other hosts. Dev needs eval for React refresh.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://avatars.githubusercontent.com",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // PostHog's API paths end in a slash; without this Next would redirect them
  // (see instrumentation-client.ts).
  skipTrailingSlashRedirect: true,
  // Pages are dynamic only because they read the locale cookie, and hold no
  // private data (that lives client-side behind the API). Next's default
  // for dynamic pages, no-store, keeps them out of the back/forward cache;
  // no-cache still revalidates every load but lets Back restore instantly.
  // HTML documents only: RSC requests (missing `rsc`) and files (a dot in
  // the path) keep Next's own headers, so static prefetches stay CDN-cacheable.
  async headers() {
    return [
      // Nothing here is meant to be framed: a framing page could trick a
      // click on the single-click actions (delete, accept an invite).
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // invite links carry their token in the path
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
          // browsers only honour it over HTTPS; after one visit they never
          // try plain HTTP again, so a network attacker cannot strip TLS
          ...(dev
            ? []
            : [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=63072000; includeSubDomains",
                },
              ]),
        ],
      },
      {
        source: "/((?!_next/|.*\\.).*)",
        missing: [{ type: "header", key: "rsc" }],
        headers: [{ key: "Cache-Control", value: "private, no-cache" }],
      },
    ];
  },
  // The real backend: Next serves /api/auth/* itself and passes the rest of
  // /api/* to the Rust API, so the browser talks to one origin (ADR 0018).
  // The pattern skips auth/ because afterFiles rewrites run before dynamic
  // routes like api/auth/[...all], and would send sign-in to Rust.
  async rewrites() {
    const api = process.env.API_URL;
    return {
      // PostHog proxy (instrumentation-client.ts), on in every build.
      beforeFiles: [
        {
          source: "/ingest/static/:path*",
          destination: "https://us-assets.i.posthog.com/static/:path*",
        },
        {
          source: "/ingest/:path*",
          destination: "https://us.i.posthog.com/:path*",
        },
      ],
      afterFiles: api
        ? [
            {
              source: "/api/:path((?!auth(?:/|$)).*)",
              destination: `${api}/:path`,
            },
          ]
        : [],
      fallback: [],
    };
  },
  // 90 for the landing's product shots: text in them blurs at the default 75
  images: { qualities: [75, 90], formats: ["image/avif", "image/webp"] },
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
