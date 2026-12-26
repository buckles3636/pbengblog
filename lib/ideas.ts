import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db, transaction } from "./db";
import { HttpError } from "./http";
import { assignTags, tagsSql } from "./tags";
import { ideaInputSchema, ideaSaveSchema, type ProjectIdea } from "../shared/ideas";
import { site } from "../site/config";

/** The reply of the ideas API when site/config.ts sends ideas to another app. */
export function ideasMoved() {
  if (!site.ideasUrl) return undefined;
  const error = `Project ideas have moved to ${site.ideasUrl}.`;
  return Response.json({ error }, { status: 410 });
}

function fromRow(row: any): ProjectIdea {
  return {
    id: row.id,
    title: row.title,
    details: row.details,
    done: row.done,
    version: row.version,
    updatedAt: new Date(row.updated_at).toISOString(),
    tags: row.tags ?? [],
  };
}

export async function listIdeas(): Promise<ProjectIdea[]> {
  return (
    await db().query(
      `SELECT project_ideas.*, ${tagsSql("idea")} FROM project_ideas ORDER BY done,created_at DESC,id`,
    )
  ).rows.map(fromRow);
}

export async function writeIdea(input: unknown, id?: string): Promise<ProjectIdea> {
  if (id) z.uuid().parse(id);
  const value = id ? ideaSaveSchema.parse(input) : ideaInputSchema.parse(input);
  return transaction(async (client) => {
    const result = id
      ? await client.query(
          "UPDATE project_ideas SET title=$2,details=$3,done=$4,version=version+1,updated_at=now() WHERE id=$1 AND version=$5 RETURNING *",
          [id, value.title, value.details, value.done, "version" in value ? value.version : null],
        )
      : await client.query(
          "INSERT INTO project_ideas(id,title,details,done) VALUES($1,$2,$3,$4) RETURNING *",
          [randomUUID(), value.title, value.details, value.done],
        );
    if (!result.rows[0])
      throw new HttpError(
        409,
        "This idea changed or was deleted in another tab. Your edits are still here; copy them before reloading.",
      );
    const idea = fromRow(result.rows[0]);
    return { ...idea, tags: await assignTags(client, "idea", idea.id, value.tags) };
  });
}

export async function deleteIdea(id: string, version: unknown) {
  z.uuid().parse(id);
  const expected = z.number().int().positive().parse(version);
  const result = await db().query(
    "DELETE FROM project_ideas WHERE id=$1 AND version=$2 RETURNING id",
    [id, expected],
  );
  if (!result.rowCount)
    throw new HttpError(
      409,
      "This idea changed or was deleted in another tab. Reload before removing it.",
    );
}
