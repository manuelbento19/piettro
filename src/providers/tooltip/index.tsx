import { TooltipProvider } from "@/components/ui/tooltip";
import { ReactNode } from "react";

export function AppTooltipProvider({ children }: { children: ReactNode }) {
  return <TooltipProvider>{children}</TooltipProvider>;
}
