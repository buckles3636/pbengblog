// Prints one setting from .env for shell scripts, so they never evaluate the file as code.
import "../lib/env";

const defaults: Record<string, string | undefined> = {
  DATA_DIR: ".local",
  DATABASE_URL: undefined,
  EDITOR_PORT: "3011",
  WEB_PORT: "3012",
};

const name = process.argv[2];
if (!(name in defaults)) throw new Error(`Unknown setting: ${name}`);
const value = process.env[name] || defaults[name];
if (!value) throw new Error(`${name} is not set`);
console.log(value);
