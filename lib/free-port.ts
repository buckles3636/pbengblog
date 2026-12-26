import { createServer } from "node:net";

/** The first loopback port from `start` that no program listens on and is not in `taken`; 0 picks any. */
export async function freePort(start: number, taken: number[] = []): Promise<number> {
  for (let port = start; port < start + 50; port++) {
    if (taken.includes(port)) continue;
    const found = await new Promise<number>((resolve) => {
      const server = createServer().once("error", () => resolve(0));
      server.listen(port, "127.0.0.1", () => {
        const address = server.address();
        server.close(() => resolve(typeof address === "object" && address ? address.port : 0));
      });
    });
    if (found) return found;
  }
  throw new Error(`No free port from ${start}`);
}
