import { useState } from "react";

export function useDialogState({
  open: openProp,
  onOpenChange,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
} = {}) {
  const [internalOpen, setInternalOpen] = useState(false);

  return {
    open: openProp ?? internalOpen,
    setOpen: onOpenChange ?? setInternalOpen,
  };
}

export function useEntityDialogState() {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return {
    detailsOpen,
    setDetailsOpen,
    editOpen,
    setEditOpen,
    deleteOpen,
    setDeleteOpen,
    openEdit: () => {
      setDetailsOpen(false);
      setEditOpen(true);
    },
    openDelete: () => {
      setDetailsOpen(false);
      setDeleteOpen(true);
    },
  };
}
