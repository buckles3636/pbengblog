// Container health check: the login page answers through the same proxy key as real visitors.
import { config } from "dotenv";

config({ path: "/app/.env", quiet: true });
const response = await fetch(`http://127.0.0.1:${process.env.EDITOR_PORT || 3011}/login`, {
  headers: { "x-editor-proxy-key": process.env.EDITOR_PROXY_SECRET || "" },
});
process.exit(response.ok ? 0 : 1);
