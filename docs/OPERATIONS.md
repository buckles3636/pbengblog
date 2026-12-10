# Operations

History: [history/](history/).

## Cloud Backend Setup (Ubuntu 24.04 LTS)

>=2 vCPUs, 4 GB RAM, 40 GB disk; firewall SSH only (`3011`/`5544` loopback).

```sh
sudo apt update && sudo apt install -y git python3 python3-venv openssl util-linux
git clone https://github.com/YOUR_ACCOUNT/YOUR_BLOG.git && cd YOUR_BLOG
bash scripts/node.sh npm ci && cp .env.example .env && chmod 600 .env
# Edit .env: DB/editor creds, session key, SITE_*, EDITOR_ORIGIN=http://localhost:3011
docker compose up -d --wait db
bash scripts/node.sh npm run db:migrate && bash scripts/node.sh npm run build --workspace @pbengblog/editor
bash scripts/start-editor.sh
ssh -N -L 3011:127.0.0.1:3011 blog@YOUR_SERVER_IP   # laptop tunnel
```

## Persistent Data, Backups & Restore

- **PG 17:** vol `pbengblog_postgres`, `127.0.0.1:5544`. Never `docker compose down -v`.
- **Paths:** `$DATA_DIR/{uploads,migrations,releases}` (`.local/uploads`), `.env` (`0600`).

```sh
bash scripts/backup.sh                             # -> .local/backups (or PB_BACKUP_DIR; no auto-prune)
bash scripts/restore-test.sh /absolute/path/printed/by/backup
PB_BACKUP_REMOTE=your-remote:BlogBackups bash scripts/backup-offsite.sh   # plaintext; use private/crypt remote
rclone copy REMOTE:FOLDER/DATED-BACKUP .local/restore-from-drive && bash scripts/restore-test.sh "$PWD/.local/restore-from-drive"
```

- **Prod restore:** stop publisher, empty DB, `pg_restore --exit-on-error --single-transaction --no-owner --no-acl`, restore uploads, set `DATABASE_URL` & `DATA_DIR`, migrate, clear `editor_sessions`, mark active `publication_jobs` failed before starting publisher, verify editor/build. Creds excluded; keep off-host copy.

## Build, Vercel Release & Rollback

```sh
npm run dev && npm run publish && npm run build:published   # static -> apps/web/out/
npm run preview:export && npm run build:preview             # draft preview -> preview-current.json
bash scripts/release.sh                                     # Vercel preview (--production for live)
bash scripts/prepare-release.sh && python3 scripts/deploy.py "$(cat .local/prepared-release)" --check
python3 scripts/deploy.py "$(cat .local/prepared-release)" --production
```

- **Update:** backup, review deps, typecheck+tests, migrate matching version, restore-test; keep `upstream` at template for private forks.
- **Vercel:** Docker, Python 3, `flock`, `.local/deploy-config.json` (from `docs/deploy-config.example.json`, `0600`+token path). Disconnect Git auto-deploys; release pins Node 24. Receipts: `.local/deployments/`. Rollback: promote prior deploy from `.local/deployments/production.json` in Vercel (DB/drafts intact).

## Editor, Proxy & Publisher

`.env` (`0600`): `EDITOR_PASSWORD`, `EDITOR_SESSION_SECRET` (`openssl rand -hex 32`, >=32 chars, independent), `EDITOR_ORIGIN`, `PUBLISHER_ENABLED`, `SITE_URL` (`EDITOR_USERNAME` unused).

```sh
bash scripts/node.sh npm run db:migrate && bash scripts/node.sh npm run build --workspace @pbengblog/editor
bash scripts/start-editor.sh                       # PB_EDITOR_CONTAINER (default pbengblog-editor), 127.0.0.1:3011
bash scripts/install-publisher.sh && sudo loginctl enable-linger "$USER"
systemctl --user status pbengblog-publisher.service && journalctl --user -u pbengblog-publisher.service
```

- **Container:** `unless-stopped`, RO app/deps/config, RW uploads/tmp, dropped caps, limits (re-run `start-editor.sh` on changes).
- **Optional proxy:** `docs/editor-deploy-config.example.json`->`.local/editor-deploy-config.json`, matching `EDITOR_PROXY_SECRET`; restart editor before dedicated tunnel path. `python3 scripts/deploy-editor.py --check` / `--setup` (init) / no flag (update).
- **Auth/UI:** 12h HttpOnly/Secure/SameSite=Strict cookie + 1yr HSTS, throttles, origin/proxy checks, no reset (clear `editor_sessions` or rotate `EDITOR_SESSION_SECRET`). Autosave 5s; uploads <=12 MB (PNG/JPEG/WebP/GIF); dates `YYYY`/`YYYY-MM`/`YYYY-MM-DD`; **History** restores as new revision; **Sign out** saves.
- **Publisher (`005_publication_jobs.sql`):** `PUBLISHER_ENABLED=true`, rebuild/recreate editor; logs `.local/publications/`. Re-run installer on DB change; restart on code update. Restart fails interrupted builds & checks Vercel IDs; `needs_review` blocks until receipt, Vercel history & `pbengblogPublication` checked and DB job resolved.

## Theme, Ideas & Tests

- **Theme:** `shared/template-theme.css`, `apps/web/app/monochrome.css`, `apps/editor/app/editor.css`.
- **Ideas (`007_project_ideas.sql`):** `/ideas` (`project_ideas`, `idea_tags`, adds `Server`/`Hardware`/`Business`); manual save; excluded from exports.
- **Tests (never prod):** `npm test`; `DATABASE_URL=.../auth_test npx tsx --test tests/auth.integration.ts`; `tests/ideas.{integration,e2e}.ts` on `publish_test`.
