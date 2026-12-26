// Prints a free loopback port, so the browser tests never reach another program.
import { createServer } from "node:net";

const server = createServer().listen(0, "127.0.0.1", () => {
  const address = server.address();
  if (address && typeof address === "object") console.log(address.port);
  server.close();
});
