import { expect, it } from "vite-plus/test";

import { fileArtifactOperation } from "./FileArtifactCards.logic";

it.each([
  ["add", "created"],
  ["Created", "created"],
  ["delete", "deleted"],
  ["removed", "deleted"],
  ["renamed", "renamed"],
  ["move", "renamed"],
  ["update", "edited"],
  // Older servers report new files as modified too, so this must not claim more than it knows.
  ["modified", "edited"],
])("reads %s as %s", (kind, operation) => {
  expect(fileArtifactOperation(kind)).toBe(operation);
});
