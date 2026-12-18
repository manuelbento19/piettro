import { useCallback, useEffect } from "react";

import { useLatest } from "@/hooks/ui/use-latest";
import { loadProviders, refreshProviders } from "@/actions/agents";
import { reportError } from "@/lib/ipc";
import { useAgentsStore } from "@/stores/agents";

export function useAgentProviders() {
  const { state, setState } = useAgentsStore();
  const setStateRef = useLatest(setState);

  const load = useCallback(async () => {
    try {
      await loadProviders((data) => setStateRef.current(data));
    } catch (error) {
      reportError(error, "agent-providers");
    }
  }, [setStateRef]);

  const refresh = useCallback(async () => {
    await refreshProviders((data) => setStateRef.current(data));
  }, [setStateRef]);

  useEffect(() => {
    void load();
  }, [load]);

  return { providers: state.providers, refreshing: state.refreshing, refresh };
}
