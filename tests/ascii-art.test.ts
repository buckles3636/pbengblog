import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  ART_COLS,
  ART_ROWS,
  assessArt,
  fallbackArt,
  normaliseFrame,
  validateArt,
} from "../shared/ascii-art";
import { styleProblems, toArt } from "../scripts/art/checks";
import { scenes } from "../site/art/scenes";

test("reviewed project artwork is valid and animated", () => {
  const dir = "site/art";
  const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
  assert.deepEqual(files.sort(), scenes.map((scene) => `${scene.slug}.json`).sort());
  for (const f of files) {
    const art = JSON.parse(readFileSync(`${dir}/${f}`, "utf8"));
    assert.deepEqual(validateArt(art), [], f);
    assert.equal(art.slug + ".json", f);
    assert.ok(new Set(art.frames).size > 2, `${f} animates`);
  }
});

test("fallback artwork is valid for any title", () => {
  const art = fallbackArt("new-project", "A Brand New Project — With Ümlauts & Symbols!");
  assert.deepEqual(validateArt(art), []);
});

test("untrusted output is rejected or normalised", () => {
  assert.ok(
    validateArt({
      version: 1,
      slug: "x",
      cols: 72,
      rows: 26,
      fps: 8,
      concept: "",
      frames: ["<script>"],
    }).length,
  );
  const html = {
    version: 1,
    slug: "x",
    cols: ART_COLS,
    rows: ART_ROWS,
    fps: 8,
    concept: "",
    frames: ["é".repeat(5)].map(normaliseFrame),
  };
  assert.ok(validateArt(html).some((p) => p.includes("non-ASCII")));
  const frame = normaliseFrame("abc\r\n\tdef");
  assert.equal(frame.split("\n").length, ART_ROWS);
  assert.ok(frame.split("\n").every((l) => l.length === ART_COLS));
  const blank = {
    version: 1 as const,
    slug: "x",
    cols: ART_COLS,
    rows: ART_ROWS,
    fps: 8,
    concept: "",
    source: "procedural" as const,
    frames: Array(10).fill(normaliseFrame("")),
  };
  assert.ok(assessArt(blank).length);
});

test("a model answer is clipped to the grid and checked against the writeup", () => {
  const patch = { row: 3, col: ART_COLS - 2, text: "XY12\u0007<b>", accent: true };
  const answer = {
    research: [],
    concept: "Test",
    layout: "",
    fps: 99,
    base: "",
    frames: [{ patches: [patch, { ...patch, row: 99 }] }, { patches: [] }],
  };
  const art = toArt("test", answer, "openai:test");
  assert.deepEqual(validateArt(art), []);
  assert.equal(art.fps, 12);
  assert.ok(art.frames[0].split("\n")[3].endsWith("XY"));
  const label = { row: 5, col: 20, text: "NE555", accent: false };
  const labelled = toArt("test", { ...answer, frames: [{ patches: [label] }] }, "openai:test");
  const invented = (source: string) =>
    styleProblems(labelled, source).some((problem) => problem.includes("NE555"));
  assert.ok(invented("A motor driver"));
  assert.ok(!invented("A motor driver with an NE555"));
});
