import { useCallback, useEffect, useRef } from "react";

import { reportError } from "@/lib/ipc";
import { loadPrompts } from "@/actions/agents";
import { useAgentsStore } from "@/stores/agents";

export function usePromptVault() {
  const { state, setState } = useAgentsStore();
  const setStateRef = useRef(setState);

  useEffect(() => {
    setStateRef.current = setState;
  }, [setState]);

  const refresh = useCallback(async () => {
    try {
      await loadPrompts((data) => setStateRef.current(data));
    } catch (error) {
      reportError(error, "prompt-vault");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { prompts: state.prompts, refresh };
}
