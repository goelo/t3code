export type FileArtifactOperation = "created" | "deleted" | "renamed" | "edited";

/**
 * Providers each use their own word, and checkpoints from older servers call every change
 * "modified", so only an explicit word counts as created, deleted, or renamed.
 */
export function fileArtifactOperation(kind: string): FileArtifactOperation {
  const word = kind.trim().toLowerCase();
  if (/^(?:add|creat|new)/.test(word)) return "created";
  if (/^(?:delet|remov)/.test(word)) return "deleted";
  if (/^(?:renam|mov)/.test(word)) return "renamed";
  return "edited";
}
