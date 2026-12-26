// Builds the website from the current release, or from the draft preview with --preview.
import { spawn } from "node:child_process";
import path from "node:path";
import { root } from "../lib/env";
import { currentRelease } from "../lib/releases";

const { dir } = await currentRelease(process.argv.includes("--preview"));
const build = spawn("npm", ["run", "build", "--workspace", "@pbengblog/web"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, CONTENT_SNAPSHOT: path.join(dir, "articles.json") },
});
build.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
