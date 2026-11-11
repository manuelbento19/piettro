import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NodeTitle } from "@/components/canvas/partials/node-title";

describe("NodeTitle", () => {
  it("commits edits on Enter", () => {
    const onChange = vi.fn();
    render(<NodeTitle value="Shell" placeholder="Terminal" onChange={onChange} />);

    fireEvent.doubleClick(screen.getByText("Shell"));
    const input = screen.getByDisplayValue("Shell");
    fireEvent.change(input, { target: { value: "Build" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).toHaveBeenCalledWith("Build");
    expect(screen.queryByText("Shell")).not.toBeNull();
  });

  it("commits edits on blur", () => {
    const onChange = vi.fn();
    render(<NodeTitle value="Shell" placeholder="Terminal" onChange={onChange} />);

    fireEvent.doubleClick(screen.getByText("Shell"));
    const input = screen.getByDisplayValue("Shell");
    fireEvent.change(input, { target: { value: "Build" } });
    fireEvent.blur(input);

    expect(onChange).toHaveBeenCalledWith("Build");
  });

  it("discards edits on Escape", () => {
    const onChange = vi.fn();
    render(<NodeTitle value="Shell" placeholder="Terminal" onChange={onChange} />);

    fireEvent.doubleClick(screen.getByText("Shell"));
    const input = screen.getByDisplayValue("Shell");
    fireEvent.change(input, { target: { value: "Build" } });
    fireEvent.keyDown(input, { key: "Escape" });

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByText("Shell")).not.toBeNull();
  });

  it("does not commit an unchanged title", () => {
    const onChange = vi.fn();
    render(<NodeTitle value="Shell" placeholder="Terminal" onChange={onChange} />);

    fireEvent.doubleClick(screen.getByText("Shell"));
    fireEvent.keyDown(screen.getByDisplayValue("Shell"), { key: "Enter" });

    expect(onChange).not.toHaveBeenCalled();
  });
});
