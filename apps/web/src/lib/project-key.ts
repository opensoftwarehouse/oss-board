/** Same rule as the API: 2 to 10 characters, a letter first, then letters or digits. */
export const KEY_PATTERN = "[A-Za-z][A-Za-z0-9]{1,9}";

/** A task prefix suggested from a project name: "Mobile app" → "MOB". */
export function keyFrom(name: string): string {
  const clean = name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/^[0-9]+/, "");
  return clean.slice(0, 3);
}
