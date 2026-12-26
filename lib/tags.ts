import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { db } from "./db";
import { type Tag } from "../shared/content";
import { tagNameSchema } from "../shared/article-schema";
import { HttpError } from "./http";

export async function listTags(): Promise<Tag[]> {
  return (await db().query("SELECT id,name FROM tags ORDER BY lower(name),id")).rows;
}

export async function createTag(input: unknown): Promise<Tag> {
  const name = tagNameSchema.parse(input);
  // Reuse an existing spelling; concurrent creates also return the same tag.
  return (
    await db().query(
      "INSERT INTO tags(id,name) VALUES($1,$2) ON CONFLICT (lower(name)) DO UPDATE SET name=tags.name RETURNING id,name",
      [randomUUID(), name],
    )
  ).rows[0];
}

export async function renameTag(id: string, input: unknown, expected: unknown): Promise<Tag> {
  const name = tagNameSchema.parse(input);
  const previous = tagNameSchema.parse(expected);
  try {
    const r = await db().query(
      "UPDATE tags SET name=$2 WHERE id=$1 AND name=$3 RETURNING id,name",
      [id, name, previous],
    );
    if (!r.rows[0])
      throw new HttpError(409, "Tag changed in another tab. Reload tags before renaming.");
    return r.rows[0];
  } catch (e: any) {
    if (e.code === "23505") throw new HttpError(409, "A tag with that name already exists.");
    throw e;
  }
}

/** Posts and ideas share one set of tags, joined through post_tags and idea_tags. */
type Tagged = "post" | "idea";
const parents = { post: "posts", idea: "project_ideas" };

/** Selects a row's tags as a JSON array named `tags`. */
export const tagsSql = (kind: Tagged) => `COALESCE((
  SELECT jsonb_agg(jsonb_build_object('id',t.id,'name',t.name) ORDER BY lower(t.name),t.id)
  FROM ${kind}_tags link JOIN tags t ON t.id=link.tag_id
  WHERE link.${kind}_id=${parents[kind]}.id
),'[]'::jsonb) AS tags`;

/** Replaces the tags of a post or an idea; returns them with their current names. */
export async function assignTags(client: PoolClient, kind: Tagged, id: string, tags: Tag[]) {
  const ids = [...new Set(tags.map((tag) => tag.id))].sort();
  const known = await client.query<Tag>(
    "SELECT id,name FROM tags WHERE id=ANY($1::uuid[]) ORDER BY lower(name),id FOR SHARE",
    [ids],
  );
  if (known.rowCount !== ids.length)
    throw new HttpError(400, "Unknown tag. Reload tags and choose an existing tag.");
  await client.query(`DELETE FROM ${kind}_tags WHERE ${kind}_id=$1`, [id]);
  await client.query(`INSERT INTO ${kind}_tags(${kind}_id,tag_id) SELECT $1,unnest($2::uuid[])`, [
    id,
    ids,
  ]);
  return known.rows;
}
