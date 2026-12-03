import { useCallback, useEffect, useRef } from "react";

import { reportError } from "@/lib/ipc";
import { loadAgentPresets } from "@/actions/agents";
import { useAgentsStore } from "@/stores/agents";

export function useAgentPresets() {
  const { state, setState } = useAgentsStore();
  const setStateRef = useRef(setState);

  useEffect(() => {
    setStateRef.current = setState;
  }, [setState]);

  const refresh = useCallback(async () => {
    try {
      await loadAgentPresets((data) => setStateRef.current(data));
    } catch (error) {
      reportError(error, "agent-presets");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { presets: state.presets, refresh };
}
