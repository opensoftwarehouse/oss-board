/**
 * Runs once when a Next server starts (instrumentation.md in the Next docs).
 * An API-mode server loads the auth setup here, so a missing setting stops
 * the boot (`env` in lib/auth.ts) instead of the first sign-in. The demo has
 * no auth to check, and a build has no secrets yet.
 */
export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PUBLIC_DATA_SOURCE === "api" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    await import("@/lib/auth");
  }
}
