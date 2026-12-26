// Runs the editor and the website together. When one stops, or on Ctrl-C, both do.
import { spawn } from "node:child_process";
import "../lib/env";

// Each app gets its own process group: npm does not pass signals on to Next.
const apps = ["editor", "web"].map((app) =>
  spawn("npm", ["run", "dev", "--workspace", `@pbengblog/${app}`], {
    stdio: ["ignore", "inherit", "inherit"],
    detached: true,
  }),
);

function stop() {
  for (const { pid } of apps)
    try {
      process.kill(-pid!, "SIGTERM");
    } catch {
      // Already gone.
    }
}

for (const app of apps)
  app.on("exit", (code) => {
    process.exitCode ||= code ?? 0;
    stop();
  });
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, stop);
