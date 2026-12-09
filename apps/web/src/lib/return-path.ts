/** Where /login sends people back to after signing in. */
export const RETURN_PARAM = "next";

/**
 * The path to come back to, or null when `value` is not a same-origin path.
 * `?next=` is user input: without this check a crafted link
 * (`/login?next=//evil.example`) would bounce a fresh session off-site.
 */
export function safeReturnPath(value: string | null): string | null {
  if (!value?.startsWith("/") || value.startsWith("//")) return null;
  // the URL parser treats "\" like "/" in the path, so "/\evil.example" is off-site too
  const url = new URL(value, "http://same.origin");
  if (url.origin !== "http://same.origin") return null;
  // dot segments collapse after the checks above: "/.//evil.example" comes
  // out as "//evil.example", which a browser reads as another host
  const path = `${url.pathname}${url.search}${url.hash}`;
  return path.startsWith("//") ? null : path;
}

/** /login, remembering the current page so sign-in can come back to it. */
export function loginPathFor(current: string): string {
  return `/login?${RETURN_PARAM}=${encodeURIComponent(current)}`;
}
