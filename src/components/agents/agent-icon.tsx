import { getAgentIcon } from "@/lib/agents";

type Props = {
  provider?: string | null;
  className?: string;
  style?: React.CSSProperties;
};

export function AgentIcon({ provider, className, style }: Props) {
  const Icon = getAgentIcon(provider);

  // eslint-disable-next-line react-hooks/static-components
  return <Icon className={className} style={style} />;
}
