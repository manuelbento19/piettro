const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export function formatDate(value: string | null | undefined, fallback = "—"): string {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : DATE_FORMATTER.format(date);
}

export function wordCount(value: string | null | undefined): number {
  const text = value?.trim();
  return text ? text.split(/\s+/).length : 0;
}

export function formatWordCount(count: number): string {
  return `${count} ${count === 1 ? "word" : "words"}`;
}
