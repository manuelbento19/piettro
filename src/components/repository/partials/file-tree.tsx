import { useEffect, useMemo, useRef, useState } from "react";
import { hotkeysCoreFeature, syncDataLoaderFeature } from "@headless-tree/core";
import { useTree } from "@headless-tree/react";
import { Minus, Plus } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { Tree, TreeItem, TreeItemLabel } from "@/components/ui/tree";
import type { GitFileChange } from "@/types/git";

type FileTreeNode = {
  name: string;
  fullPath: string;
  children: string[];
  file?: GitFileChange;
};

type FileTreeProps = {
  files: GitFileChange[];
  staged: boolean;
  selectedPath: string | null;
  selectedStaged: boolean;
  pending: string | null;
  onSelect: (path: string, staged: boolean) => void;
  onStage: (path: string) => void;
  onUnstage: (path: string) => void;
};

const ROOT_ID = "root";
const ROW_CLASS =
  "group flex items-center gap-1 rounded-md pr-1.5 text-left transition-colors hover:bg-muted/50 data-[selected=true]:bg-accent/70 data-[selected=true]:hover:bg-accent/70";
const LABEL_CLASS =
  "min-w-0 flex-1 bg-transparent py-1 text-xs hover:bg-transparent in-data-[selected=true]:bg-transparent in-data-[selected=true]:text-foreground";

function folderId(path: string) {
  return `dir:${path}`;
}

function fileId(path: string) {
  return `file:${path}`;
}

function statusLetter(file: GitFileChange, staged: boolean): string {
  if (!staged && file.conflicted) return "!";
  if (!staged && file.untracked) return "U";
  const code = staged ? file.indexStatus : file.worktreeStatus;
  return code && code !== "." ? code : "M";
}

function statusColor(letter: string): string {
  if (letter === "A" || letter === "U") return "text-emerald-600 dark:text-emerald-400";
  if (letter === "M" || letter === "T") return "text-sky-600 dark:text-sky-400";
  if (letter === "D") return "text-red-600 dark:text-red-400";
  if (letter === "R" || letter === "C") return "text-violet-600 dark:text-violet-400";
  if (letter === "!") return "text-destructive";
  return "text-muted-foreground";
}

function buildTreeItems(files: GitFileChange[]): Record<string, FileTreeNode> {
  const items: Record<string, FileTreeNode> = {
    [ROOT_ID]: { name: "", fullPath: "", children: [] },
  };

  for (const file of files) {
    const parts = file.path.split("/").filter(Boolean);
    if (parts.length === 0) continue;
    let parentId = ROOT_ID;
    let currentPath = "";

    for (const segment of parts.slice(0, -1)) {
      currentPath = currentPath ? `${currentPath}/${segment}` : segment;
      const id = folderId(currentPath);
      if (!items[id]) {
        items[id] = { name: segment, fullPath: currentPath, children: [] };
        items[parentId].children.push(id);
      }
      parentId = id;
    }

    const id = fileId(file.path);
    if (!items[id]) {
      items[id] = {
        name: parts[parts.length - 1],
        fullPath: file.path,
        children: [],
        file,
      };
      items[parentId].children.push(id);
    } else {
      items[id].file = file;
    }
  }

  const sortChildren = (id: string) => {
    const node = items[id];
    node.children.sort((leftId, rightId) => {
      const left = items[leftId];
      const right = items[rightId];
      const leftIsFolder = !left.file;
      const rightIsFolder = !right.file;
      if (leftIsFolder !== rightIsFolder) return leftIsFolder ? -1 : 1;
      return left.name.localeCompare(right.name, undefined, {
        numeric: true,
        sensitivity: "base",
      });
    });
    for (const childId of node.children) {
      if (!items[childId].file) sortChildren(childId);
    }
  };
  sortChildren(ROOT_ID);

  return items;
}

export function FileTree({
  files,
  staged,
  selectedPath,
  selectedStaged,
  pending,
  onSelect,
  onStage,
  onUnstage,
}: FileTreeProps) {
  const items = useMemo(() => buildTreeItems(files), [files]);
  const folderIds = useMemo(
    () => Object.keys(items).filter((id) => id !== ROOT_ID && !items[id].file),
    [items],
  );
  const [expandedItems, setExpandedItems] = useState<string[]>(folderIds);
  const knownFolderIds = useRef(new Set(folderIds));

  const tree = useTree<FileTreeNode>({
    state: { expandedItems },
    setExpandedItems,
    rootItemId: ROOT_ID,
    indent: 14,
    getItemName: (item) => item.getItemData().fullPath,
    isItemFolder: (item) => !item.getItemData().file,
    dataLoader: {
      getItem: (itemId) => items[itemId] ?? items[ROOT_ID],
      getChildren: (itemId) => items[itemId]?.children ?? [],
    },
    onPrimaryAction: (item) => {
      const file = item.getItemData().file;
      if (file) onSelect(file.path, staged);
    },
    features: [syncDataLoaderFeature, hotkeysCoreFeature],
  });

  useEffect(() => {
    const added = folderIds.filter((id) => !knownFolderIds.current.has(id));
    knownFolderIds.current = new Set(folderIds);
    if (added.length > 0) {
      setExpandedItems((current) => [...current, ...added]);
    }
    tree.rebuildTree();
  }, [folderIds, items, tree]);

  return (
    <Tree tree={tree} className="gap-0">
      {tree.getItems().map((item) => {
        const node = item.getItemData();
        const file = node.file;
        const title = file
          ? file.originalPath
            ? `${file.originalPath} → ${file.path}`
            : file.path
          : node.fullPath;

        if (!file) {
          return (
            <TreeItem key={item.getId()} item={item} asChild title={title} className={ROW_CLASS}>
              <div>
                <TreeItemLabel className={LABEL_CLASS}>
                  <span className="truncate font-mono text-[11px]">{node.name}</span>
                </TreeItemLabel>
              </div>
            </TreeItem>
          );
        }

        const letter = statusLetter(file, staged);
        const selected = selectedPath === file.path && selectedStaged === staged;

        return (
          <TreeItem
            key={item.getId()}
            item={item}
            asChild
            title={title}
            data-selected={selected}
            aria-current={selected ? "true" : undefined}
            className={ROW_CLASS}
          >
            <div>
              <TreeItemLabel className={LABEL_CLASS}>
                <span
                  className={cn(
                    "w-3 shrink-0 text-center font-mono text-[10px] font-bold",
                    statusColor(letter),
                  )}
                >
                  {letter}
                </span>
                <span className="min-w-0 flex-1 truncate font-mono text-[11px]">{node.name}</span>
              </TreeItemLabel>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="shrink-0 text-muted-foreground opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
                disabled={pending !== null}
                aria-label={staged ? `Unstage ${file.path}` : `Stage ${file.path}`}
                title={staged ? "Unstage" : "Stage"}
                onClick={(event) => {
                  event.stopPropagation();
                  if (staged) onUnstage(file.path);
                  else onStage(file.path);
                }}
              >
                {staged ? <Minus /> : <Plus />}
              </Button>
            </div>
          </TreeItem>
        );
      })}
    </Tree>
  );
}
