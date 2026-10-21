import { ThemeProvider } from "@/providers/theme";
import { ReactNode } from "react";
import { AppTooltipProvider } from "./tooltip";

export function AppProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <AppTooltipProvider>{children}</AppTooltipProvider>
    </ThemeProvider>
  );
}
