import test from "node:test";
import assert from "node:assert/strict";
import { activityFromRows, type PostRow, type RevisionRow } from "../lib/activity";

const post = (id: string, o: Partial<PostRow> = {}): PostRow => ({
  id,
  native: false,
  created_at: "2026-09-30T00:00:00Z",
  published_version: 9,
  first_published: null,
  ...o,
});

const rev = (
  post_id: string,
  version: number,
  day: string,
  tags: string[],
  coming_soon = false,
): RevisionRow => ({ post_id, version, created_at: `2026-${day}T12:00:00Z`, tags, coming_soon });

test("imported posts tagged complete on import day do not count", () => {
  const a = activityFromRows(
    [post("a")],
    [
      rev("a", 1, "09-30", []),
      rev("a", 2, "09-30", ["Electronics", "Project & Writeup Finished"]),
      rev("a", 3, "10-05", ["Electronics", "Project & Writeup Finished"]),
    ],
  );
  assert.deepEqual(a, {});
});

test("moving from in progress or awaiting writeup to complete counts once, at that revision", () => {
  const a = activityFromRows(
    [post("a"), post("b")],
    [
      rev("a", 1, "10-01", ["In Progress"]),
      rev("a", 2, "11-02", ["Project & Writeup Finished"]),
      rev("a", 3, "11-20", ["Project & Writeup Finished"]),
      rev("b", 1, "10-01", ["Project Finished Awaiting Writeup"]),
      rev("b", 2, "11-05", ["Project & Writeup Finished"]),
    ],
  );
  assert.deepEqual(a, {
    a: { at: "2026-11-02T12:00:00.000Z", kind: "completed" },
    b: { at: "2026-11-05T12:00:00.000Z", kind: "completed" },
  });
});

test("unpublished completions are ignored", () => {
  const a = activityFromRows(
    [post("a", { published_version: 1 })],
    [rev("a", 1, "10-01", ["In Progress"]), rev("a", 2, "11-02", ["Project & Writeup Finished"])],
  );
  assert.deepEqual(a, {});
});

test("new editor posts count from first publication, falling back to creation", () => {
  const a = activityFromRows(
    [
      post("n", {
        native: true,
        created_at: "2026-11-01T00:00:00Z",
        first_published: "2026-11-10T00:00:00Z",
      }),
      post("m", { native: true, created_at: "2026-11-03T00:00:00Z" }),
    ],
    [rev("n", 1, "11-01", ["In Progress"])],
  );
  assert.deepEqual(a, {
    n: { at: "2026-11-10T00:00:00.000Z", kind: "new" },
    m: { at: "2026-11-03T00:00:00.000Z", kind: "new" },
  });
});

test("revisions with a status field use it; older revisions fall back to tags", () => {
  const withStatus = (post_id: string, version: number, day: string, status: string) => ({
    ...rev(post_id, version, day, []),
    status,
  });
  const a = activityFromRows(
    [post("a"), post("b")],
    [
      rev("a", 1, "10-01", ["In Progress"]),
      withStatus("a", 2, "11-12", "complete"),
      withStatus("b", 1, "10-01", "progress"),
      withStatus("b", 2, "11-14", "progress"),
    ],
  );
  assert.deepEqual(a, { a: { at: "2026-11-12T12:00:00.000Z", kind: "completed" } });
});
