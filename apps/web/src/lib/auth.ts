// Sign-in for the real backend (ADR 0018). Better Auth owns identity only:
// GitHub sign-in, the session cookie and short-lived JWTs that the Rust API
// verifies against /api/auth/jwks. Workspaces, roles and every product table
// live in the Rust API.
import { betterAuth } from "better-auth";
import { jwt } from "better-auth/plugins";
import { Pool } from "pg";
import { privacyHooks } from "./auth-privacy";

/**
 * An env var, or `dev` outside a production API-mode server. A server missing
 * one used to start anyway: on an http base URL (cookies without Secure),
 * with the wrong JWT issuer and audience, and sign-in failing at the first
 * click. It now refuses to start: instrumentation.ts loads this module at
 * boot. Builds (NEXT_PHASE) and the demo pass.
 */
function env(name: string, dev: string) {
  const value = process.env[name];
  if (value) return value;
  const serving =
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build" &&
    process.env.NEXT_PUBLIC_DATA_SOURCE === "api";
  if (serving) throw new Error(`${name} must be set to serve API mode`);
  return dev;
}

const baseURL = env("BETTER_AUTH_URL", "http://localhost:3000");

// The reverse proxies in front of Next, as IPs or CIDR ranges. Without them
// Better Auth trusts only a single-address X-Forwarded-For: behind a proxy
// that appends to it no client IP resolves and every sign-in shares one
// rate-limit bucket. Leave it empty when Next is reachable directly.
const trustedProxies = process.env.TRUSTED_PROXIES?.split(",")
  .map((p) => p.trim())
  .filter(Boolean);

export const auth = betterAuth({
  baseURL,
  database: new Pool({ connectionString: process.env.DATABASE_URL }),
  socialProviders: {
    github: {
      clientId: env("GITHUB_CLIENT_ID", ""),
      clientSecret: env("GITHUB_CLIENT_SECRET", ""),
      // the GitHub login is how invites find people, so keep it
      mapProfileToUser: (profile) => ({ githubLogin: profile.login }),
      // Rewrite it on every sign-in, not only at sign-up: after a GitHub
      // rename the old login belongs to someone else, and an invite sent to
      // it must not match this user any more.
      overrideUserInfoOnSignIn: true,
    },
  },
  user: {
    additionalFields: {
      githubLogin: { type: "string", required: false },
    },
  },
  // Without this a signed-in user could rename their githubLogin through
  // /update-user and accept a GitHub invite meant for someone else.
  disabledPaths: ["/update-user"],
  account: {
    // nothing to refresh: the tokens are never stored (auth-privacy.ts)
    updateAccountOnSignIn: false,
  },
  databaseHooks: privacyHooks,
  advanced: {
    ipAddress: {
      trustedProxies: trustedProxies?.length ? trustedProxies : undefined,
    },
  },
  plugins: [
    jwt({
      jwt: {
        issuer: baseURL,
        audience: baseURL,
        // only what the Rust API mirrors; no email (ADR 0019)
        definePayload: ({ user }) => ({
          name: user.name,
          handle: user.githubLogin ?? "",
          image: user.image ?? null,
        }),
      },
    }),
  ],
});
