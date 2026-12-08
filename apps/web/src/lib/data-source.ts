/**
 * Which backend the app talks to. "demo" (the default) is the mock in the
 * browser, no account needed; "api" signs in with GitHub and uses the Rust API.
 * Inlined at build time, so one build serves one source.
 */
export const DATA_SOURCE: "demo" | "api" =
  process.env.NEXT_PUBLIC_DATA_SOURCE === "api" ? "api" : "demo";
