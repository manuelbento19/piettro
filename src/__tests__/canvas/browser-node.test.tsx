import type { ReactNode } from "react";
import type { NodeProps } from "@xyflow/react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BrowserNode } from "@/components/canvas/partials/browser";
import { normalizeBrowserUrl } from "@/lib/browser";
import type { FlowNode } from "@/types/canvas";

const { updateNodeData, openExternalMock, previewUrlMock } = vi.hoisted(() => ({
  updateNodeData: vi.fn(),
  openExternalMock: vi.fn(() => Promise.resolve()),
  previewUrlMock: vi.fn<(url: string) => Promise<string>>(),
}));

vi.mock("@xyflow/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@xyflow/react")>();
  return { ...actual, useReactFlow: () => ({ updateNodeData }) };
});

vi.mock("@/services/browser", () => ({
  openExternal: openExternalMock,
  previewUrl: previewUrlMock,
}));

vi.mock("@/components/canvas/partials/node-frame", () => ({
  NodeFrame: ({ header, children }: { header: ReactNode; children: ReactNode }) => (
    <div>
      <div>{header}</div>
      <div>{children}</div>
    </div>
  ),
}));

function renderNode(data: Record<string, unknown> = {}, selected = false) {
  const props = {
    id: "n-1",
    type: "browser",
    data: { title: "Browser", url: "", ...data },
    selected,
  } as unknown as NodeProps<FlowNode>;
  return render(<BrowserNode {...props} />);
}

beforeEach(() => {
  updateNodeData.mockReset();
  openExternalMock.mockReset();
  openExternalMock.mockResolvedValue(undefined);
  previewUrlMock.mockReset();
  previewUrlMock.mockImplementation((url) =>
    Promise.resolve(url.replace("http://localhost", "http://127.0.0.1")),
  );
});

describe("normalizeBrowserUrl", () => {
  it("adds http and normalizes local and web URLs", () => {
    expect(normalizeBrowserUrl(" localhost:3000 ")).toBe("http://localhost:3000/");
    expect(normalizeBrowserUrl("http://127.0.0.1:5173/app?tab=1")).toBe(
      "http://127.0.0.1:5173/app?tab=1",
    );
    expect(normalizeBrowserUrl("https://example.com/path")).toBe("https://example.com/path");
  });

  it("rejects empty and non-http URLs", () => {
    expect(normalizeBrowserUrl("  ")).toBeNull();
    expect(normalizeBrowserUrl("not a url")).toBeNull();
    expect(normalizeBrowserUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeBrowserUrl("data:text/html,hi")).toBeNull();
    expect(normalizeBrowserUrl("file:///etc/passwd")).toBeNull();
  });
});

describe("BrowserNode", () => {
  it("shows an empty state and loads a normalized URL through the preview proxy", async () => {
    renderNode();
    expect(screen.getByText("Preview a local or web app")).not.toBeNull();

    const input = screen.getByLabelText("Browser URL");
    fireEvent.change(input, { target: { value: "localhost:3000" } });
    fireEvent.submit(input.closest("form")!);

    expect(updateNodeData).toHaveBeenCalledWith("n-1", { url: "http://localhost:3000/" });
    expect(previewUrlMock).toHaveBeenCalledWith("http://localhost:3000/");
    const frame = await screen.findByTitle("Browser preview");
    expect(frame.getAttribute("src")).toBe("http://127.0.0.1:3000/");
    expect(screen.queryByText("Preview a local or web app")).toBeNull();
  });

  it("rejects invalid URLs with a visible error", () => {
    renderNode();
    const input = screen.getByLabelText("Browser URL");
    fireEvent.change(input, { target: { value: "javascript:alert(1)" } });
    fireEvent.submit(input.closest("form")!);

    expect(screen.getByRole("alert").textContent).toContain("Enter a valid http(s) URL");
    expect(updateNodeData).not.toHaveBeenCalled();
    expect(previewUrlMock).not.toHaveBeenCalled();
    expect(screen.queryByTitle("Browser preview")).toBeNull();
  });

  it("supports history, reload, and opening in the external browser", async () => {
    renderNode({ url: "http://localhost:3000/" });
    await screen.findByTitle("Browser preview");
    const input = screen.getByLabelText("Browser URL");
    fireEvent.change(input, { target: { value: "http://localhost:4000/" } });
    fireEvent.submit(input.closest("form")!);

    const back = screen.getByRole("button", { name: "Back" }) as HTMLButtonElement;
    const forward = screen.getByRole("button", { name: "Forward" }) as HTMLButtonElement;
    expect(updateNodeData).toHaveBeenCalledWith("n-1", { url: "http://localhost:4000/" });
    expect(back.disabled).toBe(false);
    expect(forward.disabled).toBe(true);
    const frame4000 = await screen.findByTitle("Browser preview");
    expect(frame4000.getAttribute("src")).toBe("http://127.0.0.1:4000/");

    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    const reloadedFrame = await screen.findByTitle("Browser preview");
    expect(reloadedFrame).not.toBe(frame4000);
    expect(previewUrlMock).toHaveBeenCalledTimes(3);

    fireEvent.click(back);
    const frame3000 = await screen.findByTitle("Browser preview");
    expect(frame3000.getAttribute("src")).toBe("http://127.0.0.1:3000/");
    expect(forward.disabled).toBe(false);

    fireEvent.click(forward);
    const forwardFrame = await screen.findByTitle("Browser preview");
    expect(forwardFrame.getAttribute("src")).toBe("http://127.0.0.1:4000/");

    fireEvent.click(screen.getByRole("button", { name: "Open in browser" }));
    expect(openExternalMock).toHaveBeenCalledWith("http://localhost:4000/");
  });

  it("shows an error when the preview proxy cannot be prepared", async () => {
    previewUrlMock.mockRejectedValueOnce(new Error("proxy unavailable"));
    renderNode({ url: "http://localhost:3000/" });

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Could not prepare this preview",
    );
    expect(screen.getByText("Preview unavailable")).not.toBeNull();
    expect(screen.queryByTitle("Browser preview")).toBeNull();
    expect(updateNodeData).not.toHaveBeenCalled();
  });

  it("keeps wheel events inside the preview from zooming the canvas", async () => {
    renderNode({ url: "http://localhost:3000/" });
    const frame = await screen.findByTitle("Browser preview");
    expect(frame.closest(".nowheel")).not.toBeNull();
  });

  it("covers the iframe until the node is selected", async () => {
    const { unmount } = renderNode({ url: "http://localhost:3000/" });
    await screen.findByText("Click to interact");

    unmount();
    renderNode({ url: "http://localhost:3000/" }, true);
    await screen.findByTitle("Browser preview");
    expect(screen.queryByText("Click to interact")).toBeNull();
  });
});
