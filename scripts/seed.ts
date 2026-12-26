// Copies the articles in site/content into an empty database as drafts, with their images.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "../lib/db";
import { root } from "../lib/env";
import { storeMedia } from "../lib/media";
import { createPost, listPosts } from "../lib/posts";
import { createTag } from "../lib/tags";
import type { Article } from "../shared/content";

/** Uploads every /media file the articles use; returns them with the new addresses. */
async function uploadMedia(source: string): Promise<Article[]> {
  const names = new Set([...source.matchAll(/"\/media\/([\w.-]+)"/g)].map((match) => match[1]));
  let result = source;
  for (const name of names) {
    const file = await readFile(path.join(root, "site/public/media", name));
    const { url } = await storeMedia(file, name);
    result = result.replaceAll(`"/media/${name}"`, `"${url}"`);
  }
  return JSON.parse(result);
}

try {
  if ((await listPosts()).length) console.log("Articles already exist; nothing added.");
  else {
    const articles = await uploadMedia(
      await readFile(path.join(root, "site/content/articles.json"), "utf8"),
    );
    // Oldest first, so the editor lists the newest on top.
    for (const article of articles.reverse()) {
      const tags = await Promise.all((article.tags ?? []).map((tag) => createTag(tag.name)));
      await createPost({ ...article, tags });
    }
    console.log(`Added ${articles.length} demo drafts. Publish them from the editor.`);
  }
} finally {
  await db().end();
}
