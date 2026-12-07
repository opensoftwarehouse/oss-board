/**
 * Runs `fn` when the browser is idle, so preloading code for UI that is
 * likely to open soon never competes with the first paint or an input.
 * Safari has no requestIdleCallback; a short timeout stands in.
 */
export function whenIdle(fn: () => void): () => void {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(fn, { timeout: 3000 });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(fn, 1500);
  return () => clearTimeout(id);
}
