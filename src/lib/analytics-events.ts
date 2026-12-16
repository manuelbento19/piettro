export const ANALYTICS_EVENTS = {
  appInstalled: "app_installed",
  appOpened: "app_opened",
  appClosed: "app_closed",
  appUpdated: "app_updated",
  workspaceCreated: "workspace_created",
  agentSessionCreated: "agent_session_created",
  agentMessageSent: "agent_message_sent",
  multiAgentWorkflowStarted: "multi_agent_workflow_started",
} as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[keyof typeof ANALYTICS_EVENTS];
