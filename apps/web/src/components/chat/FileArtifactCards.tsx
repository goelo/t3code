import { useSyncLayout } from "@legendapp/list/react";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { fileBasename } from "@t3tools/shared/path";
import { T, useGT } from "gt-react";
import { ChevronDownIcon, FileTextIcon } from "lucide-react";
import { use, useState, type MouseEvent } from "react";
import { cn } from "~/lib/utils";
import { resolveDiffPathForWorkspace } from "../../diffFileActions";
import { formatWorkspaceRelativePath } from "../../filePathDisplay";
import { rightPanelHostRef, useRightPanelStore } from "../../rightPanelStore";
import { Button } from "../ui/button";
import { MiddleTruncate } from "../ui/middle-truncate";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { DiffStatLabel, hasNonZeroStat } from "./DiffStatLabel";
import { fileArtifactOperation } from "./FileArtifactCards.logic";
import { PierreEntryIcon } from "./PierreEntryIcon";
import { TimelineRowCtx, type TimelineRow } from "./timelineRowContext";

const MAX_LIVE_CARDS = 3;

/** One changed file as a compact card: the card opens its diff, the corner button the whole file. */
export function FileArtifactCard({
  path,
  kind,
  moreFiles = 0,
  additions = 0,
  deletions = 0,
  resolvedTheme,
  workspaceRoot,
  repositoryRoot,
  threadRef,
  onOpenDiff,
  onContextMenu,
}: {
  path: string;
  /** The provider's or checkpoint's own word for the change. */
  kind: string;
  /** Files the same edit touched beyond `path`. */
  moreFiles?: number;
  additions?: number | undefined;
  deletions?: number | undefined;
  resolvedTheme: "light" | "dark";
  workspaceRoot: string | undefined;
  repositoryRoot?: string | undefined;
  threadRef: ScopedThreadRef | null;
  onOpenDiff: (() => void) | undefined;
  onContextMenu?: ((event: MouseEvent) => void) | undefined;
}) {
  const gt = useGT();
  const name = fileBasename(path);
  const displayPath = formatWorkspaceRelativePath(path, workspaceRoot);
  // Files in one turn often share a name, so the card also says which folder it means.
  const folder = displayPath.slice(0, Math.max(0, displayPath.length - name.length - 1));
  const panelPath = resolveDiffPathForWorkspace({ filePath: path, workspaceRoot, repositoryRoot });
  const operation = fileArtifactOperation(kind);
  const operationLabel =
    operation === "created"
      ? gt("Created", { $context: "status of a changed file" })
      : operation === "deleted"
        ? gt("Deleted", { $context: "status of a changed file" })
        : operation === "renamed"
          ? gt("Renamed", { $context: "status of a changed file" })
          : gt("Edited", { $context: "status of a changed file" });

  return (
    <div
      data-file-artifact={path}
      className="group/artifact relative flex w-full max-w-[26.25rem] items-center rounded-xl border border-border bg-card shadow-xs transition-colors hover:border-input"
      onContextMenu={
        onContextMenu
          ? (event) => {
              event.preventDefault();
              onContextMenu(event);
            }
          : undefined
      }
    >
      <button
        type="button"
        disabled={onOpenDiff === undefined}
        onClick={onOpenDiff}
        aria-label={gt("Open diff of {name}", { name: displayPath })}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl p-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-default"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted">
          <PierreEntryIcon pathValue={path} kind="file" theme={resolvedTheme} className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 text-sm font-medium text-foreground">
            <MiddleTruncate value={name} title={displayPath} />
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className="shrink-0">
              {moreFiles > 0
                ? gt(
                    "{operation}, {count, plural, one {{count} more file} other {{count} more files}}",
                    { operation: operationLabel, count: moreFiles },
                  )
                : operationLabel}
            </span>
            {hasNonZeroStat({ additions, deletions }) ? (
              <>
                <span aria-hidden="true">·</span>
                <DiffStatLabel additions={additions} deletions={deletions} layout="inline" />
              </>
            ) : null}
            {folder ? (
              <>
                <span aria-hidden="true">·</span>
                <MiddleTruncate value={folder} showTitle={false} />
              </>
            ) : null}
          </span>
        </span>
      </button>
      {threadRef && panelPath !== null && operation !== "deleted" ? (
        <span className="shrink-0 pe-2.5">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost-muted"
                  aria-label={gt("Open {name}", { name: displayPath })}
                  onClick={() =>
                    useRightPanelStore.getState().openFile(rightPanelHostRef(threadRef), panelPath)
                  }
                />
              }
            >
              <FileTextIcon className="size-4" />
            </TooltipTrigger>
            <TooltipPopup side="top">
              <T>View full file</T>
            </TooltipPopup>
          </Tooltip>
        </span>
      ) : null}
    </div>
  );
}

/** Files the running turn has edited so far; the finished turn's reply carries the full set. */
export function FileArtifactsTimelineRow({
  row,
}: {
  row: Extract<TimelineRow, { kind: "file-artifacts" }>;
}) {
  const ctx = use(TimelineRowCtx);
  const gt = useGT();
  const syncTimelineLayout = useSyncLayout();
  // Kept with the thread's view state: the list unmounts rows that scroll away.
  const { expandedEntries } = ctx.workGroupViewState;
  const [showAll, setShowAll] = useState(() => expandedEntries.has(row.id));
  const { onOpenToolDiff } = ctx;
  const hiddenCount = showAll ? 0 : Math.max(0, row.artifacts.length - MAX_LIVE_CARDS);
  // The newest edits are the ones being worked on, so older cards are the ones folded away.
  const visible = row.artifacts.slice(hiddenCount);
  return (
    <div className="flex flex-col items-start gap-2 px-1 pt-1">
      {hiddenCount > 0 ? (
        <Button
          type="button"
          size="xs"
          variant="ghost-muted"
          onClick={() => {
            expandedEntries.add(row.id);
            setShowAll(true);
            syncTimelineLayout();
          }}
        >
          <ChevronDownIcon className="size-3.5" />
          {gt("{count, plural, one {{count} more edited file} other {{count} more edited files}}", {
            count: hiddenCount,
          })}
        </Button>
      ) : null}
      {visible.map((artifact) => (
        <FileArtifactCard
          key={artifact.path}
          path={artifact.path}
          kind={artifact.kind}
          moreFiles={artifact.moreFiles}
          additions={artifact.additions}
          deletions={artifact.deletions}
          resolvedTheme={ctx.resolvedTheme}
          workspaceRoot={ctx.workspaceRoot}
          threadRef={ctx.threadRef}
          onOpenDiff={onOpenToolDiff ? () => onOpenToolDiff(artifact.target) : undefined}
        />
      ))}
    </div>
  );
}

/** Folds the full file tree under the cards of a turn that changed more files than fit. */
export function AllChangedFilesToggle({
  expanded,
  count,
  additions,
  deletions,
  onToggle,
}: {
  expanded: boolean;
  count: number;
  additions: number;
  deletions: number;
  onToggle: () => void;
}) {
  const gt = useGT();
  return (
    <button
      type="button"
      aria-expanded={expanded}
      data-scroll-anchor-ignore
      onClick={onToggle}
      className="flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <span className="truncate">
        {gt("All {count} changed files", { count: count.toLocaleString() })}
      </span>
      <DiffStatLabel additions={additions} deletions={deletions} layout="inline" />
      <ChevronDownIcon
        aria-hidden="true"
        className={cn(
          "size-3.5 shrink-0 transition-transform duration-200",
          expanded && "rotate-180",
        )}
      />
    </button>
  );
}
