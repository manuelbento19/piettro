import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MarkdownEditor } from "@/components/markdown-editor";

describe("MarkdownEditor", () => {
  it("renders the markdown source in a single editable surface", async () => {
    render(<MarkdownEditor value={"# One\n\nSome **bold** text."} onChange={vi.fn()} />);

    const editor = await screen.findByRole("textbox");
    await waitFor(() => {
      expect(editor.querySelector(".cm-md-h1")).not.toBeNull();
      expect(editor.querySelector(".cm-md-strong")).not.toBeNull();
      expect(editor.textContent).toContain("Some bold text.");
    });

    expect(editor.textContent).not.toContain("Some **bold** text.");
  });
});
