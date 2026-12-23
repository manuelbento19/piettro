import { type FormEvent, useEffect, useReducer } from "react";

import { normalizeBrowserUrl } from "@/lib/browser";
import { previewUrl } from "@/services/browser";

type BrowserState = {
  history: string[];
  index: number;
  draft: string;
  previewSrc: string | null;
  previewLoading: boolean;
  error: string | null;
  reloadKey: number;
};

type BrowserAction =
  | { type: "set-draft"; value: string }
  | { type: "clear-error" }
  | { type: "escape" }
  | { type: "error"; message: string }
  | { type: "navigate"; history: string[]; index: number; url: string }
  | { type: "reload" }
  | { type: "preview-ready"; src: string }
  | { type: "preview-error"; message: string };

function createState(initialUrl: string): BrowserState {
  return {
    history: initialUrl ? [initialUrl] : [],
    index: initialUrl ? 0 : -1,
    draft: initialUrl,
    previewSrc: null,
    previewLoading: Boolean(initialUrl),
    error: null,
    reloadKey: 0,
  };
}

function currentUrlOf(state: BrowserState): string {
  return state.index >= 0 ? (state.history[state.index] ?? "") : "";
}

function browserReducer(state: BrowserState, action: BrowserAction): BrowserState {
  switch (action.type) {
    case "set-draft":
      return { ...state, draft: action.value };
    case "clear-error":
      return state.error === null ? state : { ...state, error: null };
    case "escape":
      return { ...state, draft: currentUrlOf(state), error: null };
    case "error":
      return { ...state, error: action.message };
    case "navigate":
      return {
        ...state,
        history: action.history,
        index: action.index,
        draft: action.url,
        previewSrc: null,
        previewLoading: true,
        error: null,
      };
    case "reload":
      return {
        ...state,
        previewSrc: null,
        previewLoading: true,
        error: null,
        reloadKey: state.reloadKey + 1,
      };
    case "preview-ready":
      return { ...state, previewSrc: action.src, previewLoading: false };
    case "preview-error":
      return { ...state, previewLoading: false, error: action.message };
  }
}

export function useBrowserHistory(initialUrl: string, onUrlChange: (url: string) => void) {
  const [state, dispatch] = useReducer(browserReducer, initialUrl, createState);
  const currentUrl = currentUrlOf(state);
  const canGoBack = state.index > 0;
  const canGoForward = state.index >= 0 && state.index < state.history.length - 1;

  useEffect(() => {
    if (!currentUrl) return;
    let cancelled = false;
    previewUrl(currentUrl).then(
      (src) => {
        if (cancelled) return;
        dispatch({ type: "preview-ready", src });
      },
      () => {
        if (cancelled) return;
        dispatch({ type: "preview-error", message: "Could not prepare this preview" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [currentUrl, state.reloadKey]);

  const show = (nextHistory: string[], nextIndex: number) => {
    const nextUrl = nextHistory[nextIndex] ?? "";
    dispatch({ type: "navigate", history: nextHistory, index: nextIndex, url: nextUrl });
    if (nextUrl !== currentUrl) onUrlChange(nextUrl);
  };

  const navigate = (raw: string) => {
    const normalized = normalizeBrowserUrl(raw);
    if (!normalized) {
      dispatch({ type: "error", message: "Enter a valid http(s) URL" });
      return;
    }
    if (normalized === currentUrl) {
      dispatch({ type: "reload" });
      return;
    }
    const nextHistory = [...state.history.slice(0, state.index + 1), normalized];
    show(nextHistory, nextHistory.length - 1);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    navigate(state.draft);
  };

  const back = () => {
    if (!canGoBack) return;
    show(state.history, state.index - 1);
  };

  const forward = () => {
    if (!canGoForward) return;
    show(state.history, state.index + 1);
  };

  const reload = () => {
    if (!currentUrl) return;
    dispatch({ type: "reload" });
  };

  return {
    currentUrl,
    draft: state.draft,
    setDraft: (value: string) => dispatch({ type: "set-draft", value }),
    error: state.error,
    clearError: () => dispatch({ type: "clear-error" }),
    previewSrc: state.previewSrc,
    previewLoading: state.previewLoading,
    reloadKey: state.reloadKey,
    canGoBack,
    canGoForward,
    submit,
    back,
    forward,
    reload,
  };
}
