import { STATUSES, type Status } from "@/lib/api/types";

export type ShortcutAction =
  | { type: "palette" }
  | { type: "newTask" }
  | { type: "escape" }
  | { type: "move"; direction: "up" | "down" | "left" | "right" }
  | { type: "open" }
  | { type: "setStatus"; status: Status }
  | { type: "help" };

type KeyInput = Pick<
  KeyboardEvent,
  "key" | "metaKey" | "ctrlKey" | "altKey" | "defaultPrevented"
> & {
  target: EventTarget | null;
  isComposing?: boolean;
};

const TYPING =
  "input, textarea, select, [contenteditable]:not([contenteditable=false])";
// Anything that owns the keyboard while it is open. The column composer is
// one: its slot buttons take digits, arrows and Space for their pickers.
const OVERLAY =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="combobox"], [data-board-composer]';

/** True when a key press belongs to a field or an open overlay, not the board. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== "function")
    return false;
  const el = target as Element;
  return el.closest(TYPING) !== null || el.closest(OVERLAY) !== null;
}

/**
 * Maps a key press to a board action. Cmd/Ctrl+K works everywhere; every other
 * shortcut is ignored while typing, with modifiers held, or once something
 * else (a drag, a dialog) already handled the key.
 */
export function resolveShortcut(e: KeyInput): ShortcutAction | null {
  if (e.isComposing) return null;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    return { type: "palette" };
  }
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return null;
  if (isTypingTarget(e.target)) return null;

  switch (e.key) {
    case "c":
    case "C":
      return { type: "newTask" };
    case "Escape":
      return { type: "escape" };
    case "j":
    case "ArrowDown":
      return { type: "move", direction: "down" };
    case "k":
    case "ArrowUp":
      return { type: "move", direction: "up" };
    case "ArrowLeft":
      return { type: "move", direction: "left" };
    case "ArrowRight":
      return { type: "move", direction: "right" };
    case "Enter":
      return { type: "open" };
    case "?":
      return { type: "help" };
    default: {
      const index = Number(e.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < STATUSES.length) {
        return { type: "setStatus", status: STATUSES[index] };
      }
      return null;
    }
  }
}
