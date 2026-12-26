// Runs the editor and the website together; both stop when either one stops.
import { spawn } from "node:child_process";
import "../lib/env";

const apps = ["editor", "web"].map((app) =>
  spawn("npm", ["run", "dev", "--workspace", `@pbengblog/${app}`], { stdio: "inherit" }),
);
const stop = () => apps.forEach((app) => app.kill());
for (const app of apps)
  app.on("exit", (code) => {
    process.exitCode ||= code ?? 0;
    stop();
  });
process.on("SIGINT", stop).on("SIGTERM", stop);
