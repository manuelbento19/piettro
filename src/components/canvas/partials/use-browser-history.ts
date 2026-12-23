import { type FormEvent, useEffect, useState } from "react";

import { normalizeBrowserUrl } from "@/lib/browser";
import { previewUrl } from "@/services/browser";

export function useBrowserHistory(initialUrl: string, onUrlChange: (url: string) => void) {
  const [history, setHistory] = useState<string[]>(() => (initialUrl ? [initialUrl] : []));
  const [index, setIndex] = useState(initialUrl ? 0 : -1);
  const [draft, setDraft] = useState(initialUrl);
  const [reloadKey, setReloadKey] = useState(0);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(Boolean(initialUrl));
  const [error, setError] = useState<string | null>(null);

  const currentUrl = index >= 0 ? (history[index] ?? "") : "";
  const canGoBack = index > 0;
  const canGoForward = index >= 0 && index < history.length - 1;

  useEffect(() => {
    if (!currentUrl) return;
    let cancelled = false;
    previewUrl(currentUrl).then(
      (resolved) => {
        if (cancelled) return;
        setPreviewSrc(resolved);
        setPreviewLoading(false);
      },
      () => {
        if (cancelled) return;
        setPreviewLoading(false);
        setError("Could not prepare this preview");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [currentUrl, reloadKey]);

  const resetPreview = () => {
    setPreviewSrc(null);
    setPreviewLoading(true);
    setError(null);
  };

  const showUrl = (nextHistory: string[], nextIndex: number) => {
    const nextUrl = nextHistory[nextIndex] ?? "";
    setHistory(nextHistory);
    setIndex(nextIndex);
    setDraft(nextUrl);
    resetPreview();
    onUrlChange(nextUrl);
  };

  const navigate = (raw: string) => {
    const normalized = normalizeBrowserUrl(raw);
    if (!normalized) {
      setError("Enter a valid http(s) URL");
      return;
    }
    if (normalized === currentUrl) {
      resetPreview();
      setReloadKey((value) => value + 1);
      return;
    }
    const nextHistory = [...history.slice(0, index + 1), normalized];
    showUrl(nextHistory, nextHistory.length - 1);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    navigate(draft);
  };

  const back = () => {
    if (!canGoBack) return;
    showUrl(history, index - 1);
  };

  const forward = () => {
    if (!canGoForward) return;
    showUrl(history, index + 1);
  };

  const reload = () => {
    if (!currentUrl) return;
    resetPreview();
    setReloadKey((value) => value + 1);
  };

  return {
    currentUrl,
    draft,
    setDraft,
    error,
    clearError: () => setError(null),
    previewSrc,
    previewLoading,
    reloadKey,
    canGoBack,
    canGoForward,
    submit,
    back,
    forward,
    reload,
  };
}
