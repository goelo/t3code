import {
  createContext,
  use,
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type ReactNode,
} from "react";
import { ChevronRightIcon } from "lucide-react";
import { cn } from "../../lib/utils";

const GroupedRows = createContext(false);

/** Groups may span virtualized timeline items. Each part owns its trailing space. */
export function WorkLogBlock({
  layout = "standalone",
  continues = false,
  children,
}: {
  layout?: "standalone" | "group-header" | "group-content";
  continues?: boolean | undefined;
  children: ReactNode;
}) {
  return (
    <div
      className={
        continues || layout === "group-header"
          ? "pb-0"
          : layout === "group-content"
            ? "pb-3"
            : "pb-2"
      }
    >
      {children}
    </div>
  );
}

export function WorkLogList({ children }: { children: ReactNode }) {
  return (
    <GroupedRows value>
      <div className="ms-4 flex min-w-0 flex-col border-s-2 border-border ps-2 transition-opacity duration-200 motion-safe:starting:opacity-0">
        {children}
      </div>
    </GroupedRows>
  );
}

/** The collapsed look of a step or a thought: a rounded bar as wide as its label. */
export const workLogPillClassName =
  "flex w-fit min-w-0 max-w-[calc(100%-0.5rem)] items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1 transition-colors";

type RowContent = {
  icon?: ReactNode;
  label: ReactNode;
  trailing?: ReactNode;
  wrapLabel?: boolean;
};

function WorkLogPill({
  icon,
  label,
  trailing,
  wrapLabel,
  expanded,
}: RowContent & { expanded: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-sm leading-relaxed text-secondary-label select-none [&_*]:select-none">
      <div className={cn(workLogPillClassName, "group-hover/timeline-row:text-foreground")}>
        {icon ? (
          <span className="flex size-4 shrink-0 items-center justify-center">{icon}</span>
        ) : null}
        <div className={cn("min-w-0", !wrapLabel && "truncate [&_*]:whitespace-nowrap")}>
          {label}
        </div>
        <DisclosureChevron expanded={expanded} />
      </div>
      {trailing}
    </div>
  );
}

function DisclosureChevron({ expanded }: { expanded: boolean }) {
  return (
    <span className="flex size-4 shrink-0 items-center justify-center" aria-hidden>
      <ChevronRightIcon
        className={cn(
          "size-3 shrink-0 text-icon-muted opacity-70 transition-transform duration-200",
          expanded && "rotate-90",
        )}
      />
    </span>
  );
}

function WorkLogLine({ icon, label, trailing, wrapLabel }: RowContent) {
  return (
    <div
      className={cn(
        "flex min-h-6 min-w-0 gap-1.5 text-sm leading-relaxed select-none [&_*]:select-none",
        wrapLabel ? "items-start" : "items-center",
      )}
    >
      <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
        {icon ? (
          <span className="relative w-6 shrink-0 leading-0">
            <span className="inline-block size-6 overflow-hidden align-[calc(0.5cap_-_0.75rem)]">
              <span className="flex size-full items-center justify-center">{icon}</span>
            </span>
          </span>
        ) : null}
        <div
          className={cn(
            "min-w-0 flex-1 text-secondary-label",
            !wrapLabel && "truncate [&_*]:whitespace-nowrap",
          )}
        >
          {label}
        </div>
      </div>
      {trailing}
    </div>
  );
}

const interactionClassName =
  "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70";

function useRowClassName(interactive: boolean) {
  const grouped = use(GroupedRows);
  return cn(
    "group/timeline-row relative w-full min-w-0 rounded-md text-left transition-colors",
    grouped ? "px-0.5 py-0" : "px-1 py-0.5",
    interactive && interactionClassName,
  );
}

export function WorkLogButton({
  icon,
  label,
  trailing,
  wrapLabel = false,
  ...buttonProps
}: RowContent & Omit<ComponentProps<"button">, "className" | "style" | "children">) {
  const className = useRowClassName(true);
  return (
    <button {...buttonProps} type="button" className={className}>
      <WorkLogPill
        icon={icon}
        label={label}
        trailing={trailing}
        wrapLabel={wrapLabel}
        expanded={buttonProps["aria-expanded"] === true}
      />
    </button>
  );
}

/**
 * Div disclosure permits selectable detail and nested actions. One that stands alone in the
 * conversation is a bar; inside an open group it is a plain line.
 */
export function WorkLogRow({
  icon,
  label,
  trailing,
  wrapLabel = false,
  children,
  ...rowProps
}: RowContent & Omit<ComponentProps<"div">, "className" | "style">) {
  const className = useRowClassName(rowProps.onClick !== undefined);
  const grouped = use(GroupedRows);
  const expanded = rowProps["aria-expanded"];
  return (
    <div {...rowProps} className={className}>
      {expanded !== undefined && !grouped ? (
        <WorkLogPill
          icon={icon}
          label={label}
          trailing={trailing}
          wrapLabel={wrapLabel}
          expanded={expanded === true}
        />
      ) : (
        <WorkLogLine
          icon={icon}
          label={label}
          trailing={
            expanded === undefined ? (
              trailing
            ) : (
              <>
                <DisclosureChevron expanded={expanded === true} />
                {trailing}
              </>
            )
          }
          wrapLabel={wrapLabel}
        />
      )}
      {children}
    </div>
  );
}

const LIVE_EDGE_PX = 4;

export function WorkLogDetails({
  children,
  kind = "text",
  followLive = false,
}: {
  children: ReactNode;
  kind?: "text" | "panel" | "media";

  followLive?: boolean;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const atLiveEdgeRef = useRef(true);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- pins the scroller's scrollTop to the bottom after each commit while following live output
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (followLive && atLiveEdgeRef.current && scroller) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  });
  return (
    <div
      ref={scrollerRef}
      onScroll={(event) => {
        const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
        atLiveEdgeRef.current = scrollHeight - scrollTop - clientHeight <= LIVE_EDGE_PX;
      }}
      className={cn(
        "cursor-auto",
        kind === "text"
          ? "ms-4 mt-1 flex max-h-96 flex-col gap-3 overflow-auto border-s-2 border-border ps-3 pe-0.5 py-0.5 select-text transition-opacity duration-200 motion-safe:starting:opacity-0"
          : kind === "panel"
            ? "mt-0.5 mb-1.5 pb-2"
            : "mt-1",
      )}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {children}
    </div>
  );
}
