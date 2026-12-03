import { useCallback, useEffect, useRef } from "react";

import { loadProviders, refreshProviders } from "@/actions/agents";
import { reportError } from "@/lib/ipc";
import { useAgentsStore } from "@/stores/agents";

export function useAgentProviders() {
  const { state, setState } = useAgentsStore();
  const setStateRef = useRef(setState);

  useEffect(() => {
    setStateRef.current = setState;
  }, [setState]);

  const load = useCallback(async () => {
    try {
      await loadProviders((data) => setStateRef.current(data));
    } catch (error) {
      reportError(error, "agent-providers");
    }
  }, []);

  const refresh = useCallback(async () => {
    await refreshProviders((data) => setStateRef.current(data));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { providers: state.providers, refreshing: state.refreshing, refresh };
}
