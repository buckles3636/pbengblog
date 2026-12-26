import { readJson } from "../../../../../lib/http";
import { createPost, listPosts } from "../../../../../lib/posts";
import { ownerRoute } from "../../../lib/route";

export const GET = ownerRoute(async () => Response.json(await listPosts()));

export const POST = ownerRoute(async (request) =>
  Response.json(await createPost(await readJson(request)), { status: 201 }),
);
