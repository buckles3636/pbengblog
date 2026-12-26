import { NextResponse, type NextRequest } from "next/server";
import { authorized, editorOrigin, trustedProxy } from "./auth";
import { ownAuthorization, type OwnAuthRoute } from "./editor-routes";

const notFound = (headers?: HeadersInit) => new NextResponse("Not found", { status: 404, headers });

async function checkSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const publicPath = pathname === "/login" || pathname === "/api/auth/login";
  try {
    if (publicPath || (await authorized(request))) return NextResponse.next();
  } catch {
    return NextResponse.json({ error: "Editor temporarily unavailable" }, { status: 503 });
  }
  if (pathname.startsWith("/api/") || pathname.startsWith("/media/"))
    return NextResponse.json(
      { error: "Session expired. Sign in in another tab, then save this draft again." },
      { status: 401 },
    );
  return NextResponse.redirect(new URL("/login", editorOrigin()));
}

function setSecurityHeaders({ headers }: NextResponse) {
  headers.set("Cache-Control", "private, no-store");
  headers.set("CDN-Cache-Control", "no-store");
  headers.set("Vercel-CDN-Cache-Control", "no-store");
  if (editorOrigin().startsWith("https:"))
    headers.set("Strict-Transport-Security", "max-age=31536000");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "same-origin");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set(
    "Content-Security-Policy",
    "frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  );
}

/** Access check and security headers for every editor request. */
export async function checkRequest(request: NextRequest, ownAuthRoutes: OwnAuthRoute[]) {
  const own = await ownAuthorization(ownAuthRoutes, request.nextUrl.pathname, request);
  let response: NextResponse;
  if (own !== undefined) response = own ? NextResponse.next() : notFound();
  else if (trustedProxy(request)) response = await checkSession(request);
  else return notFound({ "Cache-Control": "no-store" });
  setSecurityHeaders(response);
  return response;
}
