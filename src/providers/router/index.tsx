import { lazy } from "react";
import { createHashRouter, Navigate, RouterProvider } from "react-router-dom";

import { AppShell } from "@/components/layouts/shell";

const CanvasPage = lazy(() =>
  import("@/components/canvas/page").then((module) => ({ default: module.CanvasPage })),
);
const TerminalsPage = lazy(() =>
  import("@/components/terminals/page").then((module) => ({ default: module.TerminalsPage })),
);
const NotesPage = lazy(() =>
  import("@/components/notes/page").then((module) => ({ default: module.NotesPage })),
);
const RepositoryPage = lazy(() =>
  import("@/components/repository/page").then((module) => ({ default: module.RepositoryPage })),
);
const NoteDetailPage = lazy(() =>
  import("@/components/notes/detail").then((module) => ({ default: module.NoteDetailPage })),
);

const router = createHashRouter([
  {
    path: "/",
    element: <AppShell />,
    children: [
      { index: true, element: <Navigate to="/canvas" replace /> },
      { path: "canvas", element: <CanvasPage /> },
      { path: "terminals", element: <TerminalsPage /> },
      { path: "notes", element: <NotesPage /> },
      { path: "repository", element: <RepositoryPage /> },
      { path: "notes/:noteId", element: <NoteDetailPage /> },
      { path: "*", element: <Navigate to="/canvas" replace /> },
    ],
  },
]);

export function AppRouterProvider() {
  return <RouterProvider router={router} />;
}
