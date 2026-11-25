# Tooling notes

## Package manager
pnpm only. `packageManager` is pinned in `package.json`; the `preinstall` guard (`scripts/guard-package-manager.mjs`) fails npm and yarn installs. Install with `corepack enable`, then `pnpm install`.

## Checks
- `pnpm verify` = `pnpm verify:checks` (agent setup check, MCP config check, lint, typecheck (`next typegen` then `tsc`), unit tests, spec coverage) then `pnpm build`. The build needs a migrated database (it prerenders `/` from `site_settings`): `.env.local` points at the Neon `production` branch, which is migrated only in the owner-approved phase-end deploy, so until then build against the migrated test branch: `set -a; . ./.env.test; set +a; DATABASE_URL="$TEST_DATABASE_URL" pnpm build` after `pnpm verify:checks` (a shell `DATABASE_URL` wins over `.env.local`; do not run it for `verify:checks`, whose DB tests need `DATABASE_URL` to differ from the test URL). CI runs `verify:checks`, and builds once inside `pnpm e2e`.
- `pnpm e2e`: Playwright at 1920, 1440, 768, 390 (builds against the test branch and serves on port 3100, see docs/testing.md).
- `next.config.ts` validates the four deployment variables, so lint-free commands that load it (`typecheck`, `build`, `dev`) need them set (see `.env.example`).

## shadcn/ui
Initialized with `shadcn init --pointer --base radix --preset nova` (shadcn CLI 4.23). `--pointer` adds `cursor: pointer` for enabled buttons and `[role=button]` in `globals.css`. The Nova preset sets the Geist font and neutral tokens; both are replaced by Plinth tokens in Phase 1. Aliases point to `@/shared/*`; icon library is Hugeicons.

## MCP servers (`.mcp.json`)
`next-devtools`, `shadcn`, `chrome-devtools`, and `figma-desktop` (`http://127.0.0.1:3845/mcp`, Figma desktop app open with the Dev Mode MCP server enabled). A plain GET to the Figma endpoint answers HTTP 400, which means it is alive.

## Agent access
`.claude/settings.json` denies reading `.next`, `node_modules`, `coverage`, `playwright-report`, `test-results`, `.vercel` (Read, Grep, Glob, and path-prefix Bash patterns). Next.js's generated `AGENTS.md` tells agents to read docs inside `node_modules`; it is git-ignored and overridden: use the Next.js DevTools MCP for Next.js docs.

## Figma node index
`pnpm figma:index` regenerates `docs/figma-design/nodes/` and its README from the open Figma file through the local desktop MCP. Run it when the owner updates Figma.

## Skills
See `.claude/skills/README.md`.

## Neon
- Project linked with `neon init` (org `org-hidden-base-27562314`, project `misty-hall-76421798`, branch `production`). `neon.ts` declares Postgres only (`auth: false`); new non-default branches auto-expire after 7 days by the starter policy. `.neon` (git-ignored) pins the branch.
- `neon deploy` pulled `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (direct), `NEON_BRANCH`, `NEON_BRANCH_ID` and `NEON_FUNCTION_HOST_SUFFIX` into `.env.local`. The deployed app reads only `DATABASE_URL`; the other values are local-only.
- Driver: `pg` (node-postgres) with Drizzle and `attachDatabasePool` from `@vercel/functions`, as the Neon skill recommends on Vercel. Application traffic uses the pooled URL; `drizzle-kit` uses the direct URL (`DATABASE_URL_UNPOOLED`).
- Tests use a dedicated Neon branch named `test`; its pooled URL is `TEST_DATABASE_URL` in `.env.test` (git-ignored). This branch was created with `neon branch create --name test`.
- `pg` prints a warning that `sslmode=require` is treated as `verify-full`. Neon's certificates are valid, so behavior is correct.
- Neon agent tooling: the Neon plugin `neon-postgres@neon` (installed by `neon init`) provides the Neon MCP server (OAuth) and the Neon skills (`neon`, `neon-postgres`, `neon-auth`, `neon-functions`, `neon-object-storage`, `neon-ai-gateway`, `neon-realtime`) to Claude Code. Restart Claude Code to load it. The project does not duplicate them in `.mcp.json` or `.claude/skills`.
