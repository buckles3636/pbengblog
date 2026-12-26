# Operations

Run commands from the repository root. Private files live in `.env` and `.local/` (mode 0600).

## Server

Only needed for an editor that is always reachable; a laptop you switch on to write is enough otherwise. Linux with Docker Compose, Python 3 and `flock`; 2 vCPUs, 4 GB RAM. Everything binds to loopback.

```sh
npm ci && npm run setup                     # .env, database, demo articles
npm run build --workspace @pbengblog/editor
bash scripts/start-editor.sh                # 127.0.0.1:3011
ssh -N -L 3011:127.0.0.1:3011 USER@SERVER   # from your computer
```

| `.env`                  | Meaning                                                       |
| ----------------------- | ------------------------------------------------------------- |
| `EDITOR_PORT`           | Editor, default 3011. Change `EDITOR_ORIGIN` with it          |
| `WEB_PORT`              | Website preview, default 3012                                 |
| `DB_PORT`               | PostgreSQL, default 5544. Change `DATABASE_URL` with it       |
| `EDITOR_PASSWORD`       | Owner login. Changing it ends every session.                  |
| `EDITOR_SESSION_SECRET` | At least 32 random characters: `openssl rand -hex 32`         |
| `EDITOR_ORIGIN`         | Exact address you open the editor at                          |
| `EDITOR_PROXY_SECRET`   | Only behind a reverse proxy, which sends `x-editor-proxy-key` |
| `PUBLISHER_ENABLED`     | `true` turns on **Publish to website**                        |

Update: `npm ci`, `npm run db:migrate`, build, then start the editor again. Without Node on the host, copy `.env.example` to `.env`, fill it in, run `docker compose up -d --wait db`, and prefix every `npm` with `bash scripts/node.sh`.

"Password authentication failed" after setup means an older database volume exists. `docker compose down -v` deletes it with its articles.

## Release

`.local/deploy-config.json` must name the provider; there is no default. Start from an example:

| Provider    | Example                                                                      | Result                                                  |
| ----------- | ---------------------------------------------------------------------------- | ------------------------------------------------------- |
| `vercel`    | [deploy-config.vercel.example.json](deploy-config.vercel.example.json)       | Upload through the Vercel API: [walkthrough](VERCEL.md) |
| `directory` | [deploy-config.directory.example.json](deploy-config.directory.example.json) | `siteRoot/current` symlink, switched atomically         |

```sh
bash scripts/release.sh                 # Vercel: preview URL. Directory: staged, not live
bash scripts/release.sh --production    # live
npm run preview:export && npm run build:preview   # website with drafts, local only
```

For `directory`, create `siteRoot` first, readable by the web server. Serve `siteRoot/current` and map `/page` to `page.html`. Receipts are in `.local/deployments/`; `production.json` names the previous release. Roll back by promoting it in Vercel, or by pointing `current` at the previous release's `site` folder.

## Services

```sh
bash scripts/install-service.sh publisher   # needs .local/deploy-config.json
bash scripts/install-service.sh backup      # needs .local/backup.env
bash scripts/install-service.sh preview     # last website build on 127.0.0.1:3012
sudo loginctl enable-linger "$USER"         # keep them running after logout
```

Restart the publisher after code changes; reinstall it when `DATABASE_URL` changes. Logs: `.local/publications/`. After an interruption it checks what happened and never deploys twice. `needs_review` blocks publishing until you compare the receipt with the live site and set that job's `state` to `succeeded` or `failed` in `publication_jobs`.

## Backup and restore

```sh
bash scripts/backup.sh                        # database and media, in .local/backups
bash scripts/restore-test.sh /path/to/backup  # restores into a throwaway database
```

`.local/backup.env` configures the daily offsite copy:

```sh
PB_BACKUP_REMOTE=remote:folder     # rclone destination
PB_BACKUP_KEY=/path/to/passphrase  # optional: encrypts with GPG AES-256
PB_BACKUP_KEEP=14                  # newest copies to keep
```

`.local/backups` is never pruned; delete old copies yourself. The passphrase and `.env` are not in the backup; store them elsewhere. To restore for real: stop the publisher, `pg_restore --exit-on-error --single-transaction --no-owner --no-acl` into an empty database, unpack the media into `DATA_DIR`, run `npm run db:migrate`, delete `editor_sessions`, and mark unfinished `publication_jobs` as failed.

## Editor on a domain

Use any HTTPS reverse proxy that sets `x-editor-proxy-key`, and set `EDITOR_ORIGIN` to the domain. To route through Vercel instead, create `.local/editor-deploy-config.json`, then run `python3 scripts/deploy-editor.py --setup` once, and without the flag to update:

```json
{
  "projectName": "your-blog-editor",
  "teamId": "team_YOUR_TEAM_ID",
  "tokenFile": "/absolute/path/to/vercel-token",
  "proxyKeyFile": "/absolute/path/to/editor-proxy-key",
  "domain": "edit.example.com",
  "origin": "https://your-server.example/editor-upstream"
}
```

## Downstream blogs

A blog made from this template changes `site/`, `README.md`, `AGENTS.md`, `CLAUDE.md` and the paths listed in `site/local-paths`. Everything else comes from here.

```sh
bash scripts/pull-template.sh    # fetch and merge the template, keep your own paths
bash scripts/check-template.sh   # fail when shared files differ from the template
```

The first pull into a blog that already contributed its changes here is `pull-template.sh --adopt`. `PB_TEMPLATE_URL` overrides the source. The pull stops on conflicts and never pushes.

## README pictures

```sh
npm run build && npm run media          # all, under two minutes; needs Playwright's Chromium
npm run media write hero                # chosen ones
```

`scripts/record-demo.ts` drives the built demo on a throwaway database and writes `docs/images`.

## Tests

```sh
npm test && npm run test:py          # no services; Python needs scripts/publisher-requirements.txt
npm run test:db                      # throwaway PostgreSQL container
npm run build && npm run test:e2e    # browser tests against the built editor
```

`PB_TEST_SERVER=postgresql://user:password@host:port` uses a server you started instead. Never the live one: its `*_test` databases are replaced. Inside `bash scripts/node.sh`, `test:db` needs `PB_TEST_SERVER`; `test:e2e`, `media` and `test:py` run on the host.
