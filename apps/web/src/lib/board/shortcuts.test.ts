import { describe, expect, it } from "vitest";
import { isTypingTarget, resolveShortcut } from "./shortcuts";

const press = (key: string, extra: Record<string, unknown> = {}) => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  defaultPrevented: false,
  target: document.body as EventTarget | null,
  ...extra,
});

describe("resolveShortcut", () => {
  it("maps board keys", () => {
    expect(resolveShortcut(press("c"))).toEqual({ type: "newTask" });
    expect(resolveShortcut(press("j"))).toEqual({
      type: "move",
      direction: "down",
    });
    expect(resolveShortcut(press("k"))).toEqual({
      type: "move",
      direction: "up",
    });
    expect(resolveShortcut(press("ArrowLeft"))).toEqual({
      type: "move",
      direction: "left",
    });
    expect(resolveShortcut(press("Enter"))).toEqual({ type: "open" });
    expect(resolveShortcut(press("?"))).toEqual({ type: "help" });
    expect(resolveShortcut(press("Escape"))).toEqual({ type: "escape" });
  });

  it("maps 1-5 to statuses in column order", () => {
    expect(resolveShortcut(press("1"))).toEqual({
      type: "setStatus",
      status: "backlog",
    });
    expect(resolveShortcut(press("3"))).toEqual({
      type: "setStatus",
      status: "in_progress",
    });
    expect(resolveShortcut(press("5"))).toEqual({
      type: "setStatus",
      status: "done",
    });
    expect(resolveShortcut(press("6"))).toBeNull();
    expect(resolveShortcut(press("0"))).toBeNull();
  });

  it("opens the palette with Cmd+K and Ctrl+K", () => {
    expect(resolveShortcut(press("k", { metaKey: true }))).toEqual({
      type: "palette",
    });
    expect(resolveShortcut(press("k", { ctrlKey: true }))).toEqual({
      type: "palette",
    });
  });

  it("ignores board keys while typing in a field", () => {
    for (const tag of ["input", "textarea", "select"]) {
      const el = document.createElement(tag);
      document.body.append(el);
      expect(isTypingTarget(el)).toBe(true);
      expect(resolveShortcut(press("c", { target: el }))).toBeNull();
      expect(resolveShortcut(press("1", { target: el }))).toBeNull();
      expect(resolveShortcut(press("j", { target: el }))).toBeNull();
      el.remove();
    }
  });

  it("ignores board keys in contenteditable and inside dialogs or menus", () => {
    const editable = document.createElement("div");
    editable.setAttribute("contenteditable", "true");
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    const inner = document.createElement("button");
    dialog.append(inner);
    document.body.append(editable, dialog);
    expect(resolveShortcut(press("c", { target: editable }))).toBeNull();
    expect(resolveShortcut(press("c", { target: inner }))).toBeNull();
    editable.remove();
    dialog.remove();
  });

  // its slot buttons are not text fields, but 1-4 and arrows pick values there
  it("ignores board keys on the column composer's slot buttons", () => {
    const composer = document.createElement("div");
    composer.setAttribute("data-board-composer", "");
    const slot = document.createElement("button");
    composer.append(slot);
    document.body.append(composer);
    for (const key of ["2", "ArrowDown", "Enter", "Escape", "c"]) {
      expect(resolveShortcut(press(key, { target: slot }))).toBeNull();
    }
    composer.remove();
  });

  it("still opens the palette while typing", () => {
    const input = document.createElement("input");
    document.body.append(input);
    expect(
      resolveShortcut(press("k", { metaKey: true, target: input })),
    ).toEqual({
      type: "palette",
    });
    input.remove();
  });

  it("ignores other modifier combos, composition and handled keys", () => {
    expect(resolveShortcut(press("c", { metaKey: true }))).toBeNull();
    expect(resolveShortcut(press("c", { ctrlKey: true }))).toBeNull();
    expect(resolveShortcut(press("c", { altKey: true }))).toBeNull();
    expect(resolveShortcut(press("c", { isComposing: true }))).toBeNull();
    expect(resolveShortcut(press("c", { defaultPrevented: true }))).toBeNull();
  });
});
