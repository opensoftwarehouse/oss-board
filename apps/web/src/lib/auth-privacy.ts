// ADR 0019, phase 2: keep nothing nobody uses. The GitHub tokens serve only
// to read the profile during sign-in, and the session's IP and user agent are
// never shown. They are dropped before every write rather than by turning off
// IP tracking, which Better Auth's rate limiter still needs in memory.

const noProviderTokens = {
  accessToken: null,
  refreshToken: null,
  idToken: null,
  accessTokenExpiresAt: null,
  refreshTokenExpiresAt: null,
};
const noClientDetails = { ipAddress: null, userAgent: null };

const without =
  (fields: Record<string, null>) =>
  async <T extends object>(row: T) => ({ data: { ...row, ...fields } });

/** Better Auth `databaseHooks` that keep provider tokens and client details out of the database. */
export const privacyHooks = {
  account: {
    create: { before: without(noProviderTokens) },
    update: { before: without(noProviderTokens) },
  },
  session: {
    create: { before: without(noClientDetails) },
    update: { before: without(noClientDetails) },
  },
};
