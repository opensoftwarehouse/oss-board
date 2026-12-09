-- ADR 0019, phase 2: the web app no longer stores GitHub's tokens or the
-- session's IP address and user agent (apps/web/src/lib/auth-privacy.ts).
-- Clear what earlier sign-ins left. Better Auth owns these tables and creates
-- them with its own migrate step, so they may not exist yet on a fresh database.
DO $$
BEGIN
    IF to_regclass('public.account') IS NOT NULL THEN
        UPDATE account
           SET "accessToken" = NULL, "refreshToken" = NULL, "idToken" = NULL,
               "accessTokenExpiresAt" = NULL, "refreshTokenExpiresAt" = NULL;
    END IF;
    IF to_regclass('public.session') IS NOT NULL THEN
        UPDATE session SET "ipAddress" = NULL, "userAgent" = NULL;
    END IF;
END $$;
