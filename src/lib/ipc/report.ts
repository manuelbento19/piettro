import { toast } from "sonner";

import { errorMessage } from "./errors";

export function reportError(error: unknown, id?: string): void {
  const message = errorMessage(error);
  console.error(message);

  if (id) {
    toast.error(message, { id });
  } else {
    toast.error(message);
  }
}
