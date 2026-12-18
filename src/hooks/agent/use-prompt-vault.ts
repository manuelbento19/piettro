import { useCallback, useEffect } from "react";

import { useLatest } from "@/hooks/ui/use-latest";
import { reportError } from "@/lib/ipc";
import { loadPrompts } from "@/actions/agents";
import { useAgentsStore } from "@/stores/agents";

export function usePromptVault() {
  const { state, setState } = useAgentsStore();
  const setStateRef = useLatest(setState);

  const refresh = useCallback(async () => {
    try {
      await loadPrompts((data) => setStateRef.current(data));
    } catch (error) {
      reportError(error, "prompt-vault");
    }
  }, [setStateRef]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { prompts: state.prompts, refresh };
}
