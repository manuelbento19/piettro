import { useState } from "react";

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
