// Sign-in for the real backend (ADR 0018). Better Auth owns identity only:
// GitHub sign-in, the session cookie and short-lived JWTs that the Rust API
// verifies against /api/auth/jwks. Workspaces, roles and every product table
// live in the Rust API.
import { betterAuth } from "better-auth";
import { jwt } from "better-auth/plugins";
import { Pool } from "pg";
import { privacyHooks } from "./auth-privacy";

const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

export const auth = betterAuth({
  baseURL,
  database: new Pool({ connectionString: process.env.DATABASE_URL }),
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_CLIENT_ID as string,
      clientSecret: process.env.GITHUB_CLIENT_SECRET as string,
      // the GitHub login is how invites find people, so keep it
      mapProfileToUser: (profile) => ({ githubLogin: profile.login }),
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
