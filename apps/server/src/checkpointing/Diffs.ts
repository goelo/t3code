export interface TurnDiffFileSummary {
  readonly path: string;
  readonly kind: "added" | "deleted" | "renamed" | "modified";
  readonly previousPath?: string;
  readonly additions: number;
  readonly deletions: number;
}

const KIND_BY_STATUS: Record<string, TurnDiffFileSummary["kind"]> = {
  A: "added",
  C: "added",
  D: "deleted",
  R: "renamed",
};

/** Parses `git diff --raw --numstat -z`; without `--raw` every file counts as modified. */
export function parseTurnDiffFilesFromNumstat(numstat: string): ReadonlyArray<TurnDiffFileSummary> {
  const records = numstat.split("\0");
  const files: TurnDiffFileSummary[] = [];
  const kinds = new Map<string, TurnDiffFileSummary["kind"]>();

  for (let index = 0; index < records.length; index += 1) {
    const record = records[index]!;
    // ":100644 100644 <old> <new> <status>", then the path, or both paths of a rename or copy.
    const status = /^:\d+ \d+ \S+ \S+ ([A-Z])\d*$/.exec(record)?.[1];
    if (status !== undefined) {
      index += status === "R" || status === "C" ? 2 : 1;
      kinds.set(records[index] ?? "", KIND_BY_STATUS[status] ?? "modified");
      continue;
    }
    const counts = /^(\d+|-)\t(\d+|-)\t/.exec(record);
    if (!counts) continue;

    let path = record.slice(counts[0].length);
    let previousPath: string | undefined;
    if (path.length === 0) {
      previousPath = records[index + 1];
      path = records[index + 2] ?? "";
      index += 2;
    }
    if (path.length === 0) continue;

    files.push({
      path,
      kind: kinds.get(path) ?? "modified",
      ...(previousPath === undefined ? {} : { previousPath }),
      additions: counts[1] === "-" ? 0 : Number(counts[1]),
      deletions: counts[2] === "-" ? 0 : Number(counts[2]),
    });
  }

  return files.toSorted((left, right) => left.path.localeCompare(right.path));
}

export function isGitImport(
  file: TurnDiffFileSummary,
  authoredPaths: ReadonlySet<string> | null,
): boolean {
  return (
    authoredPaths !== null &&
    !authoredPaths.has(file.path) &&
    (file.previousPath === undefined || !authoredPaths.has(file.previousPath))
  );
}
