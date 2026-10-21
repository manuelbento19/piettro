import { create, persist } from "@bentoo/state-man";

export type Theme = "light" | "dark" | "system";

const initial = { theme: "dark" as Theme };

export const useThemeStore = create(
  persist({
    name: "piettro-theme",
    data: initial,
  }),
);
