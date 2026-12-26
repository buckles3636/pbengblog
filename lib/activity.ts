import { db } from "./db";
import { articleStatus, type ProjectStatus } from "../shared/content";

// Public "last updated" signal for the homepage, computed at export time.
// Counts only two kinds of event per post:
//  - new post: the first publication of a post written in the editor
//    (imported Notion posts are dated by their Notion edit time in the web build);
//  - completion: a published revision whose status moved from in progress,
//    writeup pending or coming soon to complete.
// Ordinary edits (typos, dates, covers) do not count.

type Status = ProjectStatus;
// Revisions from migration 009 on carry a status field; older ones encode it in tags.
const status = (r: RevisionRow): Status =>
  articleStatus({
    status: r.status ?? undefined,
    tags: r.tags.map((name) => ({ name })),
    comingSoon: r.coming_soon,
  });

export type Activity = Record<string, { at: string; kind: "new" | "completed" }>;

export async function computeActivity(
  postIds: string[],
  publicationId?: string,
): Promise<Activity> {
  if (!postIds.length) return {};
  const posts = await db().query(
    `SELECT p.id, p.notion_id IS NULL AS native, p.created_at,
            (p.published->>'version')::int AS published_version,
            (SELECT min(j.created_at) FROM publication_jobs j
              WHERE j.post_id = p.id AND (j.state = 'succeeded' OR j.id::text = $2)) AS first_published
       FROM posts p WHERE p.id = ANY($1::uuid[])`,
    [postIds, publicationId ?? ""],
  );
  const revisions = await db().query(
    `SELECT post_id, version, created_at,
            COALESCE((SELECT array_agg(t->>'name') FROM jsonb_array_elements(snapshot->'tags') t), '{}') AS tags,
            COALESCE((snapshot->>'comingSoon')::boolean, false) AS coming_soon,
            snapshot->>'status' AS status
       FROM revisions WHERE post_id = ANY($1::uuid[]) ORDER BY post_id, version`,
    [postIds],
  );
  return activityFromRows(posts.rows, revisions.rows);
}

export type PostRow = {
  id: string;
  native: boolean;
  created_at: Date | string;
  published_version: number | null;
  first_published: Date | string | null;
};

export type RevisionRow = {
  post_id: string;
  version: number;
  created_at: Date | string;
  tags: string[];
  coming_soon: boolean;
  status?: string | null;
};

/** Pure event derivation (unit-tested in tests/activity.test.ts). Revisions must be ordered by post, then version. */
export function activityFromRows(posts: PostRow[], revisions: RevisionRow[]): Activity {
  const activity: Activity = {};
  const note = (id: string, at: Date | string, kind: "new" | "completed") => {
    const iso = new Date(at).toISOString();
    if (!activity[id] || activity[id].at < iso) activity[id] = { at: iso, kind };
  };
  const publishedVersion = new Map<string, number>();
  for (const p of posts) {
    publishedVersion.set(p.id, p.published_version ?? 0);
    if (p.native) note(p.id, p.first_published ?? p.created_at, "new");
  }
  let prev = null as { post: string; status: Status; tagged: boolean } | null;
  for (const r of revisions) {
    const s = status(r);
    const tagged = r.tags.length > 0 || r.coming_soon || !!r.status;
    // Untagged first revisions (Notion imports got tags in a later revision) never count.
    if (
      prev !== null &&
      prev.post === r.post_id &&
      prev.tagged &&
      prev.status !== "complete" &&
      s === "complete" &&
      r.version <= (publishedVersion.get(r.post_id) ?? 0)
    )
      note(r.post_id, r.created_at, "completed");
    prev = { post: r.post_id, status: s, tagged };
  }
  return activity;
}
