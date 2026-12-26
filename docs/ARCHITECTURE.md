# Architecture

```mermaid
flowchart LR
  editor[apps/editor<br>private, port 3011] --> db[(PostgreSQL)]
  editor --> media[DATA_DIR/uploads]
  db --> release[release scripts]
  media --> release
  release --> web[apps/web<br>static files] --> host[Vercel or a directory]
```

| Path               | Holds                                                                       |
| ------------------ | --------------------------------------------------------------------------- |
| `site/`            | Everything a site owner changes: names, skin, demo articles, art, images    |
| `apps/web`         | Static website. Never sees the database or credentials                      |
| `apps/editor`      | Private editor and its API                                                  |
| `shared/`          | Article schema, renderer and layout CSS used by both apps                   |
| `lib/`             | Database, sessions, media, publishing. Server only                          |
| `scripts/`, `ops/` | Setup, release, backup, import, services                                    |
| `db/migrations/`   | Applied in order under a lock, one transaction each; checksums are verified |

## Data

| Table                                    | Rule                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------ |
| `posts`                                  | Draft plus a separate `published` snapshot. The slug is fixed once published   |
| `revisions`                              | One per save, in the same transaction. Saving a stale version answers 409      |
| `media`                                  | Immutable files, checked by SHA-256. Never deleted: old revisions may use them |
| `tags`, `post_tags`, `idea_tags`         | One shared set of tags                                                         |
| `project_ideas`                          | Private; never exported                                                        |
| `publication_jobs`, `publisher_state`    | Queue and heartbeat of the background publisher                                |
| `editor_sessions`, `editor_login_limits` | Keyed hashes only                                                              |
| `imports`                                | Notion source ids and warnings, so a repeated import skips known pages         |

## Release

1. Export: one query reads all published snapshots; articles are validated and media hashes checked. The new release folder becomes current by an atomic rename.
2. Build: `apps/web` reads that folder only.
3. Deploy: `scripts/release.sh`, or `scripts/publisher.py` for jobs queued by the editor. Both share a lock and write receipts to `.local/deployments/`.

A failure at any step leaves the live website as it was. After an interruption the publisher only reads what happened; an unknown outcome waits for you as `needs_review`.

## Security

| Boundary | Rule                                                                                                      |
| -------- | --------------------------------------------------------------------------------------------------------- |
| Network  | Editor and database listen on loopback. Behind a reverse proxy every request needs the proxy key          |
| Session  | One owner. Random 12-hour tokens, stored as keyed hashes. A new password or session key ends all sessions |
| Cookie   | `HttpOnly`, `SameSite=Strict`; on HTTPS also `Secure` with a `__Host-` name                               |
| Login    | 10 attempts per client and 100 in total per five minutes, counted in PostgreSQL                           |
| Routes   | All need a session except sign-in. `site/editor.ts` can list exact paths that bring their own check       |
| Writes   | `Origin` must equal `EDITOR_ORIGIN`; body size is limited while reading                                   |
| Uploads  | PNG, JPEG, WebP, GIF and MP4 up to 12 MB, recognized by content. No SVG or HTML                           |
| Pages    | No framing, no indexing, no caching of drafts; links allow safe schemes only                              |

A browser crash can lose up to five seconds of writing, the autosave interval.
