import { useEffect, useRef, useState } from "react";
import { cn } from "cn";

type Props = {
  value?: string;
  placeholder?: string;
  onChange: (value: string) => void;
  className?: string;
};

export function NodeTitle({ value = "", placeholder, onChange, className }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);

  useEffect(() => {
    if (!editing) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing]);

  const start = () => {
    cancelled.current = false;
    setDraft(value);
    setEditing(true);
  };

  const commit = () => {
    setEditing(false);
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    if (draft !== value) onChange(draft);
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        className={cn(
          "nodrag nowheel min-w-0 flex-1 bg-transparent text-sm font-medium outline-none",
          className,
        )}
        placeholder={placeholder}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          } else if (event.key === "Escape") {
            event.preventDefault();
            cancelled.current = true;
            event.currentTarget.blur();
          }
        }}
        onDoubleClick={(event) => event.stopPropagation()}
      />
    );
  }

  return (
    <>
      <span
        className={cn(
          "min-w-0 shrink cursor-grab truncate text-sm font-medium select-none",
          !value && "text-muted-foreground",
          className,
        )}
        title={value || placeholder}
        onDoubleClick={(event) => {
          event.stopPropagation();
          start();
        }}
      >
        {value || placeholder}
      </span>
      <span aria-hidden className="h-full min-w-0 flex-1 cursor-grab" />
    </>
  );
}
