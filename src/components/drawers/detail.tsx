import { cn } from "cn";

export function DetailMeta({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div>
      <p className="text-[9px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
        {label}
      </p>
      <p className={cn("mt-1 truncate text-[11px] text-foreground", mono && "font-mono")}>
        {value}
      </p>
    </div>
  );
}

export function DetailCard({
  label,
  value,
  fallback,
}: {
  label: string;
  value?: string;
  fallback: string;
}) {
  return (
    <div className="rounded-xl border border-border/70 bg-card/40 p-3">
      <p className="text-[9px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
        {label}
      </p>
      <p
        className={cn(
          "mt-1.5 truncate text-[12px]",
          value ? "font-mono text-[11px] text-foreground" : "text-muted-foreground",
        )}
      >
        {value || fallback}
      </p>
    </div>
  );
}
