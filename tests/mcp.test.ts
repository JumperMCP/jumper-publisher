import { test } from "node:test";
import assert from "node:assert/strict";
import { stageSchema } from "../src/mcp";

test("oversized lists are refused before their items are checked", () => {
  for (const field of ["deletes", "patches"]) {
    const result = stageSchema.safeParse({
      base_revision: null,
      [field]: Array(101).fill(0),
    });
    // One issue for the size, none for the 101 invalid items.
    assert.deepEqual(
      result.error?.issues.map((issue) => [issue.code, issue.path]),
      [["too_big", [field]]],
    );
  }
});
