import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import type { PoolClient } from "pg";
import { db } from "../lib/db";

const dir = "db/migrations";
const STATUS = "010_project_status.sql";
const read = (name: string) => readFile(`${dir}/${name}`, "utf8");

/** Runs with the original seven migrations in a schema of its own. */
async function withOldSchema(run: (client: PoolClient) => Promise<void>) {
  const client = await db().connect();
  const schema = `migration_${randomUUID().slice(0, 8)}`;
  try {
    await client.query(`CREATE SCHEMA ${schema}; SET search_path TO ${schema}`);
    const names = (await readdir(dir)).sort().filter((name) => name < "008");
    for (const name of names) await client.query(await read(name));
    await run(client);
  } finally {
    await client.query(`DROP SCHEMA ${schema} CASCADE; RESET search_path`);
    client.release();
  }
}

async function addPost(client: PoolClient, slug: string, tag?: string) {
  const id = randomUUID();
  await client.query(
    "INSERT INTO posts (id,slug,title,summary,category,cover,blocks) VALUES ($1,$2,'Title','','','','[]')",
    [id, slug],
  );
  if (!tag) return;
  const tagId = randomUUID();
  await client.query("INSERT INTO tags (id,name) VALUES ($1,$2)", [tagId, tag]);
  await client.query("INSERT INTO post_tags (post_id,tag_id) VALUES ($1,$2)", [id, tagId]);
}

async function statuses(client: PoolClient) {
  const { rows } = await client.query("SELECT slug,status FROM posts ORDER BY slug");
  return Object.fromEntries(rows.map((row) => [row.slug, row.status]));
}

async function definition(client: PoolClient) {
  const { rows } = await client.query(
    `SELECT a.atttypid::regtype::text AS type, a.attnotnull AS required,
            pg_get_expr(d.adbin, d.adrelid) AS initial,
            (SELECT array_agg(pg_get_constraintdef(c.oid)) FROM pg_constraint c
              WHERE c.conrelid = a.attrelid AND a.attnum = ANY(c.conkey)) AS checks
       FROM pg_attribute a JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
      WHERE a.attrelid = 'posts'::regclass AND a.attname = 'status'`,
  );
  return rows[0];
}

test("status migration reads the old status tags and keeps them", async () => {
  await withOldSchema(async (client) => {
    await addPost(client, "a-progress", "In Progress");
    await addPost(client, "b-writeup", "Project Finished Awaiting Writeup");
    await addPost(client, "c-plain");
    await client.query(await read(STATUS));
    assert.deepEqual(await statuses(client), {
      "a-progress": "progress",
      "b-writeup": "writeup",
      "c-plain": "complete",
    });
    assert.equal((await client.query("SELECT 1 FROM post_tags")).rowCount, 2);
    await assert.rejects(client.query("UPDATE posts SET status='other'"));
  });
});

test("status migration leaves an existing status column alone", async () => {
  await withOldSchema(async (client) => {
    await client.query(
      `ALTER TABLE posts ADD COLUMN status text NOT NULL DEFAULT 'complete'
       CHECK (status IN ('progress', 'writeup', 'complete', 'soon'))`,
    );
    await addPost(client, "kept", "In Progress");
    await client.query("UPDATE posts SET status='soon'");
    const before = await definition(client);
    await client.query(await read(STATUS));
    assert.deepEqual(await statuses(client), { kept: "soon" });
    assert.deepEqual(await definition(client), before);
    assert.equal(before.type, "text");
  });
});

test.after(async () => {
  await db().end();
});
