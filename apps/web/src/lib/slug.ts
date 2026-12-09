/** The longest workspace slug the API accepts. */
export const SLUG_MAX = 40;

/** Same rule as the API: starts with a letter or digit, then letters, digits, -. */
export const SLUG_PATTERN = "[a-z0-9][a-z0-9\\-]*";

/** A URL-safe slug from a display name: "Café Côté" → "cafe-cote". */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/, "");
}

export function isSlug(value: string): boolean {
  return (
    value.length <= SLUG_MAX && new RegExp(`^${SLUG_PATTERN}$`).test(value)
  );
}
