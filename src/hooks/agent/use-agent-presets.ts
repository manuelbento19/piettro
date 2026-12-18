import { useCallback, useEffect } from "react";

import { useLatest } from "@/hooks/ui/use-latest";
import { reportError } from "@/lib/ipc";
import { loadAgentPresets } from "@/actions/agents";
import { useAgentsStore } from "@/stores/agents";

export function useAgentPresets() {
  const { state, setState } = useAgentsStore();
  const setStateRef = useLatest(setState);

  const refresh = useCallback(async () => {
    try {
      await loadAgentPresets((data) => setStateRef.current(data));
    } catch (error) {
      reportError(error, "agent-presets");
    }
  }, [setStateRef]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { presets: state.presets, refresh };
}
