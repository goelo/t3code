import { describe, expect, it } from "vite-plus/test";

import { parseTurnDiffFilesFromNumstat } from "./Diffs.ts";

describe("parseTurnDiffFilesFromNumstat", () => {
  it("sorts files and preserves addition and deletion counts", () => {
    const numstat = ["0\t2\tsrc/b.ts", "2\t1\ta.txt", ""].join("\0");
    expect(parseTurnDiffFilesFromNumstat(numstat)).toEqual([
      { path: "a.txt", kind: "modified", additions: 2, deletions: 1 },
      { path: "src/b.ts", kind: "modified", additions: 0, deletions: 2 },
    ]);
  });

  it("preserves both paths for renames and copies", () => {
    const numstat = [
      "0\t0\t",
      "src/old.ts",
      "src/new.ts",
      "2\t1\t",
      "src/source.ts",
      "src/copied.ts",
      "1\t0\tother.ts",
      "",
    ].join("\0");

    expect(parseTurnDiffFilesFromNumstat(numstat)).toEqual([
      { path: "other.ts", kind: "modified", additions: 1, deletions: 0 },
      {
        path: "src/copied.ts",
        kind: "modified",
        previousPath: "src/source.ts",
        additions: 2,
        deletions: 1,
      },
      {
        path: "src/new.ts",
        kind: "modified",
        previousPath: "src/old.ts",
        additions: 0,
        deletions: 0,
      },
    ]);
  });

  it("keeps binary files and empty files with zero line changes", () => {
    const numstat = ["-\t-\timage.png", "0\t0\tempty.txt", ""].join("\0");
    expect(parseTurnDiffFilesFromNumstat(numstat)).toEqual([
      { path: "empty.txt", kind: "modified", additions: 0, deletions: 0 },
      { path: "image.png", kind: "modified", additions: 0, deletions: 0 },
    ]);
  });

  it("preserves Unicode, tabs, line endings, and spaces in paths", () => {
    const path = " café\tline\r\nname.txt ";
    const numstat = `3\t2\t\0old\tname\n.txt\0${path}\0`;

    expect(parseTurnDiffFilesFromNumstat(numstat)).toEqual([
      { path, kind: "modified", previousPath: "old\tname\n.txt", additions: 3, deletions: 2 },
    ]);
    expect(parseTurnDiffFilesFromNumstat(`1\t0\t${path}\0`)).toEqual([
      { path, kind: "modified", additions: 1, deletions: 0 },
    ]);
  });

  it("reads how each file changed from the raw records", () => {
    const raw = (status: string) => `:100644 100644 1234567 89abcde ${status}`;
    const output = [
      raw("A"),
      "new.ts",
      raw("D"),
      "gone.ts",
      raw("R090"),
      "old.ts",
      "moved.ts",
      raw("M"),
      // A path that looks like a count record belongs to the raw record before it.
      "1\t2\tedited.ts",
      "3\t0\tnew.ts",
      "0\t4\tgone.ts",
      "1\t1\t",
      "old.ts",
      "moved.ts",
      "5\t6\t1\t2\tedited.ts",
      "",
    ].join("\0");
    expect(parseTurnDiffFilesFromNumstat(output).map(({ path, kind }) => [path, kind])).toEqual([
      ["1\t2\tedited.ts", "modified"],
      ["gone.ts", "deleted"],
      ["moved.ts", "renamed"],
      ["new.ts", "added"],
    ]);
  });
});
