// Bug: the realtime section's lead told visitors to "drag a card on the left
// and watch the right", but below 1024px the two boards stack, one above the
// other, so there is no left or right.
// Symptom: on a phone or tablet the instruction pointed at a layout that was
// not on screen.
// Fixed in: feat/landing-polish (the lead names "yours" and "theirs").
import { describe, expect, it } from "vitest";
import landing from "@/components/landing/t";

describe("regression: twins-copy-names-no-side", () => {
  it("the twins lead names no screen side, in any locale", () => {
    const { en, pt } = landing.twins.lead;
    expect(en).not.toMatch(/\b(left|right)\b/i);
    expect(pt).not.toMatch(/\b(esquerda|direita)\b/i);
  });
});
