import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";

// Signing in and out, and routes that site/editor.ts lists, check requests themselves.
const own = /\/api\/(auth|integrations)\//;

test("every API route goes through the owner check", () => {
  const files = globSync("apps/editor/app/api/**/route.ts").filter((file) => !own.test(file));
  assert.ok(files.length >= 10);
  for (const file of files) {
    const exported = readFileSync(file, "utf8").match(/^export .*$/gm) ?? [];
    assert.ok(exported.length, file);
    for (const line of exported)
      assert.match(line, /^export const (GET|POST|PUT|PATCH|DELETE) = ownerRoute[<(]/, file);
  }
});
