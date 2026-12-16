import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { UpdateCard } from "@/components/settings/update-card";
import type { UpdaterStatus } from "@/stores/updater";

const {
  checkForUpdatesMock,
  errorToastMock,
  isTauriMock,
  promptInstallUpdateMock,
  state,
  successToastMock,
} = vi.hoisted(() => ({
  checkForUpdatesMock: vi.fn(),
  errorToastMock: vi.fn(),
  isTauriMock: vi.fn(() => true),
  promptInstallUpdateMock: vi.fn(),
  state: {
    status: "idle" as UpdaterStatus,
    version: null as string | null,
    notes: null as string | null,
    progress: null as number | null,
    error: null as string | null,
  },
  successToastMock: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({ isTauri: isTauriMock }));
vi.mock("sonner", () => ({
  toast: { error: errorToastMock, success: successToastMock },
}));
vi.mock("@/lib/updater", () => ({ promptInstallUpdate: promptInstallUpdateMock }));
vi.mock("@/stores/updater", () => ({
  checkForUpdates: checkForUpdatesMock,
  useUpdaterStore: () => ({ state }),
}));

beforeEach(() => {
  isTauriMock.mockReturnValue(true);
  state.status = "idle";
  state.version = null;
  state.notes = null;
  state.progress = null;
  state.error = null;
  checkForUpdatesMock.mockReset();
  promptInstallUpdateMock.mockReset();
  successToastMock.mockReset();
  errorToastMock.mockReset();
});

describe("UpdateCard", () => {
  it("checks manually and reports when up to date", async () => {
    checkForUpdatesMock.mockResolvedValue(null);
    render(<UpdateCard />);

    fireEvent.click(screen.getByRole("button", { name: "Check for updates" }));

    await waitFor(() => expect(successToastMock).toHaveBeenCalledWith("Piettro is up to date"));
  });

  it("offers an available update and installs it", async () => {
    Object.assign(state, { status: "available", version: "1.5.0" });
    promptInstallUpdateMock.mockResolvedValue(true);
    render(<UpdateCard />);

    expect(screen.getByText("v1.5.0 is available to install.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Update now" }));

    await waitFor(() => expect(promptInstallUpdateMock).toHaveBeenCalledOnce());
  });

  it("shows progress while downloading", () => {
    Object.assign(state, { status: "downloading", version: "1.5.0", progress: 40 });
    render(<UpdateCard />);

    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    expect(screen.getByRole("button", { name: "Downloading…" })).toBeDisabled();
  });

  it("disables updates outside the desktop app", () => {
    isTauriMock.mockReturnValue(false);
    render(<UpdateCard />);

    expect(screen.getByText("Updates are available in the desktop app.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Desktop only" })).toBeDisabled();
  });

  it("lets a failed install be retried", async () => {
    Object.assign(state, { status: "error", version: "1.5.0", error: "signature mismatch" });
    promptInstallUpdateMock.mockResolvedValue(true);
    render(<UpdateCard />);

    expect(screen.getByText("Could not update: signature mismatch")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(promptInstallUpdateMock).toHaveBeenCalledOnce());
  });
});
