import type { NextRequest } from "next/server";
import { checkRequest } from "../../lib/editor-proxy";
import { ownAuthRoutes } from "../../site/editor";

export function proxy(request: NextRequest) {
  return checkRequest(request, ownAuthRoutes);
}

export const config = { matcher: ["/((?!_next/static|favicon.ico).*)"] };
