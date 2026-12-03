import type { CSSProperties } from "react";

import { WORKSPACE_ICON_COMPONENTS } from "@/constants/workspace";
import type { WorkspaceIcon } from "@/types/workspace";

type Props = {
  icon: WorkspaceIcon;
  className?: string;
  style?: CSSProperties;
};

export function WorkspaceGlyph({ icon, className, style }: Props) {
  const Icon = WORKSPACE_ICON_COMPONENTS[icon];
  return <Icon className={className} style={style} />;
}
