import { render } from "@testing-library/react";
import { ReactFlowProvider } from "@xyflow/react";
import { describe, expect, it } from "vitest";

import { NodeFrame } from "@/components/canvas/partials/node-frame";

function renderFrame(connectable: boolean) {
  return render(
    <ReactFlowProvider>
      <NodeFrame
        selected={false}
        accentHex="#000000"
        minWidth={100}
        minHeight={100}
        header={<span>Header</span>}
        connectable={connectable}
      >
        Body
      </NodeFrame>
    </ReactFlowProvider>,
  );
}

describe("NodeFrame", () => {
  it("renders the connection handles for connectable nodes", () => {
    const { container } = renderFrame(true);
    const source = container.querySelector(".react-flow__handle.source");
    const target = container.querySelector(".react-flow__handle.target");

    expect(source?.getAttribute("data-handleid")).toBe("out");
    expect(target?.getAttribute("data-handleid")).toBe("in");
  });

  it("does not render handles for non-connectable nodes", () => {
    const { container } = renderFrame(false);
    expect(container.querySelector(".react-flow__handle")).toBeNull();
  });
});
