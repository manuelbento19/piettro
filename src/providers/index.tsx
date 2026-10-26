import { ThemeProvider } from "@/providers/theme";
import { ReactNode } from "react";
import { AppTooltipProvider } from "./tooltip";
import { Toaster } from "@/components/ui/sonner";

export function AppProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <AppTooltipProvider>
        {children}
        <Toaster />
      </AppTooltipProvider>
    </ThemeProvider>
  );
}
