import { useEffect, useRef } from "react";

export type KeyCombo = {
  key: string;
  ctrl?: boolean;
  meta?: boolean;
  shift?: boolean;
  alt?: boolean;
};

export function useKeyboardShortcut(
  combo: KeyCombo | KeyCombo[],
  callback: VoidFunction,
  enabled: boolean = true,
): void {
  const comboRef = useRef(combo);
  const callbackRef = useRef(callback);

  useEffect(() => {
    comboRef.current = combo;
    callbackRef.current = callback;
  });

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
  }, [enabled]);
}
