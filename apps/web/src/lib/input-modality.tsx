"use client";

import { useEffect } from "react";

let lastInput: "keyboard" | "pointer" = "pointer";

/** True when the last thing the user touched was the keyboard. */
export const viaKeyboard = () => lastInput === "keyboard";

/**
 * Tracks the last input device. Keyboard-initiated changes (opening the
 * panel with Enter, Cmd+K) skip their animation; pointer ones play it.
 */
export function InputModality() {
  useEffect(() => {
    const key = () => {
      lastInput = "keyboard";
    };
    const pointer = () => {
      lastInput = "pointer";
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", pointer, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerdown", pointer, true);
    };
  }, []);
  return null;
}
