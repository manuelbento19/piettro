import { cn } from "cn";

type Props = {
  className?: string;
};

export function PiettroIcon({ className }: Props) {
  return (
    <img
      src="/favicon.svg"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cn("shrink-0 select-none", className)}
    />
  );
}
