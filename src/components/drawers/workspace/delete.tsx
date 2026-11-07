import { useState, useTransition, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useWorkspaces } from "@/hooks/use-workspaces";
import { errorMessage } from "@/lib/ipc";
import type { Workspace } from "@/types/workspace";

type Props = {
  workspace: Workspace;
  children: ReactNode;
};

export function DeleteWorkspaceDialog({ workspace, children }: Props) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { remove } = useWorkspaces();

  const handleDelete = () => {
    startTransition(async () => {
      try {
        await remove(workspace.id);
        setOpen(false);
      } catch (error) {
        toast.error(errorMessage(error));
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete workspace?</DialogTitle>
          <DialogDescription>
            “{workspace.name}” and its canvas will be permanently deleted.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          <Button variant="destructive" onClick={handleDelete} disabled={isPending}>
            <Trash2 />
            {isPending ? "Deleting…" : "Delete workspace"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
