import { NodeProps, useReactFlow } from "@xyflow/react";
import { Globe } from "lucide-react";
import { toast } from "sonner";

import { nodeAccentHex, nodeIconColor } from "@/lib/canvas";
import { openExternal } from "@/services/browser";
import type { FlowNode } from "@/types/canvas";
import { NodeFrame } from "../node-frame";
import { NodeTitle } from "../node-title";
import { BrowserToolbar } from "./browser-toolbar";
import { BrowserViewport } from "./browser-viewport";
import { useBrowserHistory } from "./use-browser-history";

export function BrowserNode({ id, data, selected }: NodeProps<FlowNode>) {
  const { updateNodeData } = useReactFlow();
  const initialUrl = typeof data.url === "string" ? data.url : "";
  const {
    currentUrl,
    draft,
    setDraft,
    error,
    clearError,
    previewSrc,
    previewLoading,
    reloadKey,
    canGoBack,
    canGoForward,
    submit,
    back,
    forward,
    reload,
  } = useBrowserHistory(initialUrl, (url) => updateNodeData(id, { url }));
  const accentHex = nodeAccentHex(data);
  const iconColor = nodeIconColor(accentHex);
  const title = data.title?.trim() || "Browser";

  const openExternally = () => {
    if (!currentUrl) return;
    void openExternal(currentUrl).catch(() => {
      toast.error("Could not open in your browser");
    });
  };

  return (
    <NodeFrame
      selected={selected}
      accentHex={accentHex}
      minWidth={360}
      minHeight={260}
      className="group/browser"
      header={
        <>
          <Globe className="size-3.5 shrink-0" style={{ color: iconColor }} />
          <NodeTitle
            value={data.title}
            placeholder="Browser"
            onChange={(title) => updateNodeData(id, { title })}
          />
        </>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <BrowserToolbar
          draft={draft}
          error={error}
          canGoBack={canGoBack}
          canGoForward={canGoForward}
          currentUrl={currentUrl}
          onDraftChange={setDraft}
          onClearError={clearError}
          onEscape={() => {
            setDraft(currentUrl);
            clearError();
          }}
          onSubmit={submit}
          onBack={back}
          onForward={forward}
          onReload={reload}
          onOpenExternal={openExternally}
        />
        <BrowserViewport
          title={title}
          currentUrl={currentUrl}
          previewSrc={previewSrc}
          previewLoading={previewLoading}
          reloadKey={reloadKey}
          selected={selected}
        />
      </div>
    </NodeFrame>
  );
}
