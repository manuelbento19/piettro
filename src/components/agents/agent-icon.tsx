import { getAgentIcon } from "@/lib/agents";

type Props = {
  provider?: string | null;
  className?: string;
};

export function AgentIcon({ provider, className }: Props) {
  const Icon = getAgentIcon(provider);

  // eslint-disable-next-line react-hooks/static-components
  return <Icon className={className} />;
}
