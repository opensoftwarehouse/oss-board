// Creates or updates Better Auth's tables (user, session, account,
// verification, jwks) in DATABASE_URL. The product tables are crates/api's
// migrations; these are Better Auth's own. Run: bun run auth:migrate
import { getMigrations } from "better-auth/db/migration";
import { auth } from "../src/lib/auth";

const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(
  auth.options,
);
if (toBeCreated.length === 0 && toBeAdded.length === 0) {
  console.log("auth tables are up to date");
} else {
  await runMigrations();
  console.log(
    `auth tables: created ${toBeCreated.map((t) => t.table).join(", ") || "none"}; added columns to ${toBeAdded.map((t) => t.table).join(", ") || "none"}`,
  );
}
process.exit(0);
