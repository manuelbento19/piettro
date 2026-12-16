import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SettingsDialog } from "@/components/settings/settings-dialog";
import { useThemeStore } from "@/stores/theme";

const { analyticsAvailableMock, errorToastMock, state, successToastMock, updateMock } = vi.hoisted(
  () => ({
    analyticsAvailableMock: vi.fn(() => true),
    errorToastMock: vi.fn(),
    state: { consent: false, ready: true },
    successToastMock: vi.fn(),
    updateMock: vi.fn(),
  }),
);

vi.mock("@/lib/analytics", () => ({ analyticsAvailable: analyticsAvailableMock }));
vi.mock("@/stores/analytics-consent", () => ({
  useAnalyticsConsentStore: () => ({ state }),
  updateAnalyticsConsent: updateMock,
}));
vi.mock("sonner", () => ({
  toast: { success: successToastMock, error: errorToastMock },
}));

function renderDialog() {
  return render(
    <SettingsDialog>
      <button type="button">Open settings</button>
    </SettingsDialog>,
  );
}

beforeEach(() => {
  useThemeStore.setState({ theme: "dark" });
  analyticsAvailableMock.mockReturnValue(true);
  state.consent = false;
  state.ready = true;
  updateMock.mockReset();
  updateMock.mockImplementation(async (checked: boolean) => {
    state.consent = checked;
  });
  successToastMock.mockReset();
  errorToastMock.mockReset();
});

describe("SettingsDialog analytics consent", () => {
  it("changes the app theme", async () => {
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));

    const light = await screen.findByRole("button", { name: "Light" });
    const dark = screen.getByRole("button", { name: "Dark" });
    const system = screen.getByRole("button", { name: "System" });
    expect(dark).toHaveAttribute("aria-pressed", "true");
    expect(light).toHaveAttribute("aria-pressed", "false");
    expect(system).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(light);

    expect(light).toHaveAttribute("aria-pressed", "true");
    expect(dark).toHaveAttribute("aria-pressed", "false");
    expect(useThemeStore.getState().theme).toBe("light");
  });

  it("opts in and persists the preference", async () => {
    const { rerender } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));

    const toggle = await screen.findByRole("switch", {
      name: /share anonymous usage analytics/i,
    });
    expect(toggle).not.toBeChecked();

    fireEvent.click(toggle);

    await waitFor(() => expect(updateMock).toHaveBeenCalledWith(true));
    await waitFor(() => expect(successToastMock).toHaveBeenCalledWith("Analytics enabled"));

    rerender(
      <SettingsDialog>
        <button type="button">Open settings</button>
      </SettingsDialog>,
    );
    expect(toggle).toBeChecked();
  });

  it("revokes consent", async () => {
    state.consent = true;
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));

    const toggle = await screen.findByRole("switch", {
      name: /share anonymous usage analytics/i,
    });
    expect(toggle).toBeChecked();

    fireEvent.click(toggle);

    await waitFor(() => expect(updateMock).toHaveBeenCalledWith(false));
    await waitFor(() => expect(successToastMock).toHaveBeenCalledWith("Analytics disabled"));
  });

  it("disables the toggle while loading and when analytics is unavailable", async () => {
    state.ready = false;
    const { rerender } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));

    const toggle = await screen.findByRole("switch", {
      name: /share anonymous usage analytics/i,
    });
    expect(toggle).toBeDisabled();
    expect(screen.getByText("Loading preference…")).toBeInTheDocument();

    state.ready = true;
    analyticsAvailableMock.mockReturnValue(false);
    rerender(
      <SettingsDialog>
        <button type="button">Open settings</button>
      </SettingsDialog>,
    );

    expect(toggle).toBeDisabled();
    expect(screen.getByText("Analytics is unavailable in this build.")).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("reports persistence errors without changing the toggle", async () => {
    updateMock.mockRejectedValueOnce(new Error("disk full"));
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));

    const toggle = await screen.findByRole("switch", {
      name: /share anonymous usage analytics/i,
    });
    fireEvent.click(toggle);

    await waitFor(() => expect(errorToastMock).toHaveBeenCalledWith("disk full"));
    expect(successToastMock).not.toHaveBeenCalled();
    expect(toggle).not.toBeChecked();
  });

  it("shows support, about, contact, and social links", async () => {
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));

    expect(await screen.findByText("Piettro")).toBeInTheDocument();
    expect(screen.getByText(`v${__APP_VERSION__}`)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /report an issue/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /email/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /contact & social/i }));

    expect(screen.getByRole("link", { name: /buy me a coffee/i })).toHaveAttribute(
      "href",
      "https://buymeacoffee.com/manuelbento19",
    );
    expect(screen.getByRole("link", { name: /star on github/i })).toHaveAttribute(
      "href",
      "https://github.com/manuelbento19/piettro",
    );
    expect(screen.getByRole("link", { name: /report an issue/i })).toHaveAttribute(
      "href",
      "https://github.com/manuelbento19/piettro/issues",
    );
    expect(screen.getByRole("link", { name: /email/i })).toHaveAttribute(
      "href",
      "mailto:manuelbentomb.223@hotmail.com",
    );
    expect(screen.getByRole("link", { name: /^github/i })).toHaveAttribute(
      "href",
      "https://github.com/manuelbento19",
    );
    expect(screen.getByRole("link", { name: /^x/i })).toHaveAttribute(
      "href",
      "https://x.com/manuelbentomb",
    );
    expect(screen.getByRole("link", { name: /^linkedin/i })).toHaveAttribute(
      "href",
      "https://www.linkedin.com/in/manuel-bento/",
    );
    expect(screen.getByRole("link", { name: /^instagram/i })).toHaveAttribute(
      "href",
      "https://www.instagram.com/manuelbento.mb/",
    );
  });
});
