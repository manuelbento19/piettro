import { createHashRouter, Navigate, RouterProvider } from "react-router-dom";

import { CanvasPage } from "@/components/canvas/page";
import { AppShell } from "@/components/layouts/shell";
import { NoteDetailPage } from "@/components/notes/detail";
import { NotesPage } from "@/components/notes/page";
import { TerminalsPage } from "@/components/terminals/page";

const router = createHashRouter([
  {
    path: "/",
    element: <AppShell />,
    children: [
      { index: true, element: <Navigate to="/canvas" replace /> },
      { path: "canvas", element: <CanvasPage /> },
      { path: "terminals", element: <TerminalsPage /> },
      { path: "notes", element: <NotesPage /> },
      { path: "notes/:noteId", element: <NoteDetailPage /> },
      { path: "*", element: <Navigate to="/canvas" replace /> },
    ],
  },
]);

export function AppRouterProvider() {
  return <RouterProvider router={router} />;
}
