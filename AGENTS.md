# Rules for coding agents

- Functional changes start in this template. Blogs made from it pull them with `scripts/pull-template.sh`; `scripts/check-template.sh` catches the reverse.
- Anything a site owner would change belongs in `site/`. Shared code and CSS contain no names, domains or theme values. Shared CSS owns layout and sizes; `site/theme.css` and `site/editor.css` own colour and type.
- No personal data, keys, real project content or home paths. Use `example.com`. Commit with a GitHub no-reply email.
- Never edit an applied migration; add the next number.
- Keep the session check, origin check, upload checks and security headers as strict as they are. A route with its own authorization is listed in `site/editor.ts`.
- Run before a commit: `npm run format`, `npm run typecheck`, `npm test`, `npm run test:py`, `npm run build`. Database tests: [docs/OPERATIONS.md](docs/OPERATIONS.md#tests).
- Docs are terse: commands and tables over prose, one place per fact.
