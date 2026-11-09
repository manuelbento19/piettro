import { useCallback, useEffect, useRef, useState } from "react";

import { errorMessage } from "@/lib/ipc";
import { loadAgentPresets } from "@/actions/agents";
import { useAgentsStore } from "@/stores/agents";

export function useAgentPresets() {
  const { state, setState } = useAgentsStore();
  const setStateRef = useRef(setState);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setStateRef.current = setState;
  }, [setState]);

  const refresh = useCallback(async () => {
    try {
      await loadAgentPresets((data) => setStateRef.current(data));
    } catch (error) {
      console.error(errorMessage(error));
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { presets: state.presets, loading: !loaded, refresh };
}
