// Exports the published articles as a release folder, or every draft with --preview.
import { parseArgs } from "node:util";
import { z } from "zod";
import { db } from "../lib/db";
import { exportSnapshot } from "../lib/export";

const { values } = parseArgs({
  options: { preview: { type: "boolean" }, "publication-id": { type: "string" } },
});
const publicationId = z.uuid().optional().parse(values["publication-id"]);
try {
  const release = await exportSnapshot(values.preview, publicationId);
  console.log(JSON.stringify(release, null, 2));
  console.log("Exported. Nothing was deployed; npm run build:published builds it.");
} finally {
  await db().end();
}
