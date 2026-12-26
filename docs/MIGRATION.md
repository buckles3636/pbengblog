# Import from Notion

For public sites made with `nextjs-notion-starter-kit`. Uses Notion's unofficial API, for reading only. Export the Notion pages as a backup first.

```sh
npm run import:notion -- --site https://your-site.example                     # list the pages
npm run import:notion -- --site https://your-site.example --apply --limit 1   # try one
npm run import:notion -- --site https://your-site.example --apply
```

Pages become **unpublished drafts** with their old addresses and tags. Pages that are unlinked, unnamed or marked not public are skipped. Repeating the command skips imported pages and never changes them.

| Notion                               | Becomes                                |
| ------------------------------------ | -------------------------------------- |
| Text, lists, code, equations, tables | The same                               |
| Images and covers                    | Stored in `DATA_DIR/uploads`           |
| Callout                              | Quote                                  |
| Embed, video, file                   | Link, not stored                       |
| Table of contents                    | Dropped; the website makes its own     |
| Unsupported block or missing image   | A visible `[Migration review: …]` note |

`.local/migrations/<host>/report.json` lists the warnings per page, next to the raw Notion data and original dates.

Before you switch the domain: read every page next to the old one, clear the review notes, set **Entry date**, run a [backup and restore test](OPERATIONS.md#backup-and-restore), and check a [preview release](OPERATIONS.md#release) on a phone.
