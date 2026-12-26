import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { createSession, sessionCookie } from "../lib/auth";
import { db } from "../lib/db";
import { checkRequest } from "../lib/editor-proxy";
import type { OwnAuthRoute } from "../lib/editor-routes";
import { ownAuthRoutes } from "../site/editor";

if (!process.env.DATABASE_URL?.endsWith("/auth_test"))
  throw new Error("Use the isolated auth_test database");
process.env.EDITOR_ORIGIN = "https://editor.example.com";
process.env.EDITOR_PASSWORD = "short-test!";
process.env.EDITOR_SESSION_SECRET = "independent-test-session-secret-32-characters";
process.env.EDITOR_PROXY_SECRET = "independent-test-proxy-secret-32-characters";

const routes: OwnAuthRoute[] = [
  {
    path: "/api/integrations/test",
    authorize: (request) => request.headers.get("authorization") === "Bearer test",
  },
  {
    path: "/api/integrations/broken",
    authorize: () => {
      throw new Error("broken");
    },
  },
];

const request = (path: string, headers: Record<string, string> = {}) =>
  new NextRequest(`http://127.0.0.1:3011${path}`, { headers });
const viaProxy = { "x-editor-proxy-key": process.env.EDITOR_PROXY_SECRET };
const passed = (response: Response) => response.headers.get("x-middleware-next") === "1";

test("a listed route uses its own authorization and fails closed", async () => {
  const token = { authorization: "Bearer test" };
  const accepted = await checkRequest(request("/api/integrations/test", token), routes);
  const refused = await checkRequest(request("/api/integrations/test"), routes);
  const broken = await checkRequest(request("/api/integrations/broken", token), routes);
  assert.ok(passed(accepted));
  for (const response of [refused, broken]) assert.equal(response.status, 404);
  for (const { headers } of [accepted, refused, broken]) {
    assert.equal(headers.get("cache-control"), "private, no-store");
    assert.equal(headers.get("x-frame-options"), "DENY");
  }
  // A session does not replace the route's own check.
  const cookie = sessionCookie(await createSession()).split(";")[0];
  const session = request("/api/integrations/test", { ...viaProxy, cookie });
  assert.equal((await checkRequest(session, routes)).status, 404);
});

test("everything not listed stays behind the proxy key and the session", async () => {
  const token = { authorization: "Bearer test" };
  for (const path of [
    "/api/integrations/test/",
    "/api/integrations/test/more",
    "/api/integrations/TEST",
    "/api/integrations/other",
    "/api/posts",
  ]) {
    assert.equal((await checkRequest(request(path, token), routes)).status, 404, path);
    const response = await checkRequest(request(path, { ...token, ...viaProxy }), routes);
    assert.equal(response.status, 401, path);
    assert.equal(response.headers.get("x-frame-options"), "DENY");
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  }
  const page = await checkRequest(request("/", viaProxy), routes);
  assert.equal(page.headers.get("location"), "https://editor.example.com/login");
  assert.ok(passed(await checkRequest(request("/login", viaProxy), routes)));
  const cookie = sessionCookie(await createSession()).split(";")[0];
  assert.ok(passed(await checkRequest(request("/api/posts", { ...viaProxy, cookie }), routes)));
});

test("this site's own routes stay within the integrations folder", () => {
  for (const { path } of ownAuthRoutes) assert.match(path, /^\/api\/integrations\/[a-z0-9-]+$/);
});

test.after(async () => {
  await db().end();
});
