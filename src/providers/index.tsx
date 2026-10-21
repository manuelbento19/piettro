import { ThemeProvider } from "@/providers/theme";
import { ReactNode } from "react";

export function AppProvider({ children }: { children: ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>;
}
