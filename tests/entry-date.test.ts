import test from "node:test";
import assert from "node:assert/strict";
import { entryDateSchema } from "../shared/article-schema";

test("entry dates preserve precision and reject impossible dates", () => {
  for (const value of ["", "2018", "2018-03", "2024-02-29"])
    assert.equal(entryDateSchema.parse(value), value);
  for (const value of ["yesterday", "2018-13", "2023-02-29", "2024-04-31", "0000", "2018-03-00"])
    assert.equal(entryDateSchema.safeParse(value).success, false);
});
