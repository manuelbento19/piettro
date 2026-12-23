import type { ReactNode } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { cn } from "cn";

import { STYLES, type Variant } from "./content-styles";

export function Loading({ variant }: { variant: Variant }) {
  return (
    <div className={STYLES[variant].loading}>
      <LoaderCircle />
    </div>
  );
}

export function Notice({
  variant,
  icon,
  title,
  description,
  actions,
  tone = "muted",
}: {
  variant: Variant;
  icon: ReactNode;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  tone?: "muted" | "destructive";
}) {
  const styles = STYLES[variant];
  return (
    <div className={styles.notice}>
      <span
        className={cn(
          styles.noticeIcon,
          tone === "destructive"
            ? "border-destructive/40 bg-destructive/10 text-destructive"
            : "bg-muted/60 text-muted-foreground",
        )}
      >
        {icon}
      </span>
      <div className={cn("flex flex-col gap-1", styles.noticeWidth)}>
        <p className={styles.title}>{title}</p>
        {description ? <p className={styles.description}>{description}</p> : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center justify-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

export function CleanState({ variant }: { variant: Variant }) {
  const styles = STYLES[variant];
  return (
    <div className={styles.clean}>
      <span className={styles.cleanIcon}>
        <Check className="text-emerald-600 dark:text-emerald-400" />
      </span>
      <div className="flex flex-col gap-1">
        <p className={styles.title}>Working tree clean</p>
        <p className={styles.description}>No staged, modified, or untracked files.</p>
      </div>
    </div>
  );
}
