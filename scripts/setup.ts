// From a fresh clone to a database with the demo articles. Safe to repeat: it keeps an
// existing .env and never adds to a database that has articles.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { freePort } from "../lib/free-port";

const root = path.resolve(import.meta.dirname, "..");
const envFile = path.join(root, ".env");
const run = (command: string, ...args: string[]) =>
  execFileSync(command, args, { cwd: root, stdio: "inherit" });

/** .env.example with random secrets. Takes the default ports, or the next free ones. */
async function newEnv() {
  const databasePassword = randomBytes(24).toString("hex");
  const ports: number[] = [];
  for (const [name, fallback] of Object.entries({
    DB_PORT: 5544,
    EDITOR_PORT: 3011,
    WEB_PORT: 3012,
  }))
    ports.push(await freePort(Number(process.env[name]) || fallback, ports));
  const [dbPort, editorPort, webPort] = ports;
  const values: Record<string, string> = {
    DB_PORT: `${dbPort}`,
    EDITOR_PORT: `${editorPort}`,
    WEB_PORT: `${webPort}`,
    POSTGRES_PASSWORD: databasePassword,
    EDITOR_PASSWORD: randomBytes(12).toString("base64url"),
    EDITOR_SESSION_SECRET: randomBytes(32).toString("hex"),
    EDITOR_ORIGIN: `http://localhost:${editorPort}`,
    DATABASE_URL: `postgresql://pbengblog:${databasePassword}@127.0.0.1:${dbPort}/pbengblog`,
  };
  return readFileSync(path.join(root, ".env.example"), "utf8").replace(
    /^(\w+)=.*$/gm,
    (line, name) => (name in values ? `${name}=${values[name]}` : line),
  );
}

if (existsSync(envFile)) console.log("Keeping the existing .env.");
else {
  writeFileSync(envFile, await newEnv(), { flag: "wx", mode: 0o600 });
  console.log("Created .env with random secrets.");
}
run("docker", "compose", "up", "--detach", "--wait", "db");
run("npm", "run", "--silent", "db:migrate");
run("npm", "run", "--silent", "db:seed");

const { editorOrigin } = await import("../lib/auth");
console.log(`
Start both apps:  npm run dev
Editor:           ${editorOrigin()}
Password:         EDITOR_PASSWORD in ${envFile}
`);
