// Prints a free port, so the browser tests never reach another program.
import { freePort } from "../lib/free-port";

console.log(await freePort(0));
