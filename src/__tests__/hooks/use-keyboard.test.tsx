import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useKeyboardShortcut } from "@/hooks/ui/use-keyboard";

function keydown(target: EventTarget, key: string) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

describe("useKeyboardShortcut", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("runs the callback and prevents the default action", () => {
    const callback = vi.fn();
    renderHook(() => useKeyboardShortcut({ key: "Backspace" }, callback));

    const event = keydown(document, "Backspace");

    expect(callback).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(true);
  });

  it("leaves editable targets untouched when ignoreEditable is set", () => {
    const callback = vi.fn();
    renderHook(() =>
      useKeyboardShortcut({ key: "Backspace" }, callback, true, { ignoreEditable: true }),
    );

    const input = document.createElement("input");
    document.body.appendChild(input);
    const event = keydown(input, "Backspace");

    expect(callback).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it("ignores contenteditable editors when ignoreEditable is set", () => {
    const callback = vi.fn();
    renderHook(() =>
      useKeyboardShortcut({ key: "Backspace" }, callback, true, { ignoreEditable: true }),
    );

    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    const child = document.createElement("span");
    editor.appendChild(child);
    document.body.appendChild(editor);
    const event = keydown(child, "Backspace");

    expect(callback).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});
