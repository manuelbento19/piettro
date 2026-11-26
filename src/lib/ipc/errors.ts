export const IPC_ERROR_CODES = {
  internal: "internal",
  noWorkspace: "no_workspace",
  sessionNotFound: "session_not_found",
  invalidInput: "invalid_input",
  workspaceMismatch: "workspace_mismatch",
} as const;

export interface IpcError {
  code: string;
  message: string;
}

export function isIpcError(value: unknown): value is IpcError {
  return (
    typeof value === "object" &&
    value !== null &&
    "code" in value &&
    "message" in value &&
    typeof (value as IpcError).code === "string" &&
    typeof (value as IpcError).message === "string"
  );
}

export function errorCode(value: unknown): string | null {
  return isIpcError(value) ? value.code : null;
}

export function errorMessage(value: unknown): string {
  if (isIpcError(value)) return value.message;
  if (value instanceof Error) return value.message;
  return String(value);
}
