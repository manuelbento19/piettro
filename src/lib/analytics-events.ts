export const ANALYTICS_EVENTS = {
  appInstalled: "app_installed",
  appOpened: "app_opened",
  appClosed: "app_closed",
  appUpdated: "app_updated",
  workspaceCreated: "workspace_created",
  workspaceExported: "workspace_exported",
  workspaceImported: "workspace_imported",
  agentSessionCreated: "agent_session_created",
  agentMessageSent: "agent_message_sent",
  multiAgentWorkflowStarted: "multi_agent_workflow_started",
  canvasNodeAdded: "canvas_node_added",
  agentPresetCreated: "agent_preset_created",
  promptCreated: "prompt_created",
  analyticsConsentGranted: "analytics_consent_granted",
} as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[keyof typeof ANALYTICS_EVENTS];
