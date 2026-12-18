import { useEffect } from "react";

import { useLatest } from "@/hooks/ui/use-latest";

type KeyCombo = {
  key: string;
  ctrl?: boolean;
  meta?: boolean;
  shift?: boolean;
  alt?: boolean;
};

type Options = {
  ignoreEditable?: boolean;
};

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    target.isContentEditable ||
    target.closest('[contenteditable]:not([contenteditable="false"])') !== null
  );
}

export function useKeyboardShortcut(
  combo: KeyCombo | KeyCombo[],
  callback: VoidFunction,
  enabled: boolean = true,
  options: Options = {},
): void {
  const comboRef = useLatest(combo);
  const callbackRef = useLatest(callback);
  const optionsRef = useLatest(options);

  useEffect(() => {
    if (!enabled) return;

    const matchCombo = (event: KeyboardEvent, combo: KeyCombo) => {
      return (
        event.key === combo.key &&
        (combo.ctrl === undefined || combo.ctrl === event.ctrlKey) &&
        (combo.meta === undefined || combo.meta === event.metaKey) &&
        (combo.shift === undefined || combo.shift === event.shiftKey) &&
        (combo.alt === undefined || combo.alt === event.altKey)
      );
    };

    const handler = (event: KeyboardEvent) => {
      if (optionsRef.current.ignoreEditable && isEditableTarget(event.target)) return;

      const combos = Array.isArray(comboRef.current) ? comboRef.current : [comboRef.current];
      for (const current of combos) {
        if (matchCombo(event, current)) {
          event.preventDefault();
          callbackRef.current();
          break;
        }
      }
    };

    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [callbackRef, comboRef, enabled, optionsRef]);
}
