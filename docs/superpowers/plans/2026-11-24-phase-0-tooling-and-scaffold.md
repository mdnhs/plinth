# Phase 0: Tooling and Scaffold Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A clean, tested, deployable Next.js + Hono + Neon skeleton with the agent tooling, test infrastructure and traceability checks the later phases depend on.

**Architecture:** One Next.js App Router app. Hono is mounted at `src/app/api/[[...route]]/route.ts` and owns `/api/*`. Feature-based folders enforced by lint. Vitest for unit/integration, Playwright (four viewports) for e2e and visual. A script enforces that every spec case id has a test.

**Tech Stack:** Next.js latest (16.x at the time of writing), React 19, TypeScript strict, pnpm 10, Hono, Drizzle + Neon, Zod, Vitest, Playwright, ESLint + `eslint-plugin-boundaries`, Prettier, shadcn CLI 4.x.

**Spec:** `docs/superpowers/specs/2026-11-24-plinth-platform-design.md`. Roadmap: `docs/superpowers/plans/2026-11-24-plinth-master-plan.md`.

## Global Constraints

- pnpm only; `packageManager` pinned; `pnpm-lock.yaml` committed; npm/yarn installs must fail.
- Only four deployment env vars: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_SITE_URL`, `DATABASE_URL`. Local test-only variables live in `.env.test` and are never deployed.
- TypeScript `strict` plus `noUncheckedIndexedAccess`. Path alias `@/*` to `src/*`.
- shadcn is initialized with `--pointer`. Icon library is Hugeicons (stroke-rounded).
- Hono owns `/api/*`; unknown API routes return JSON 404, not an HTML page.
- Agent must not read `.next/**`, `node_modules/**`, `coverage/**`, `playwright-report/**`, `test-results/**`, `.vercel/**`.
- Repo root is `/Users/nazmulhasansourab/nazmulhsourab/plinth`. Commit only when the owner has asked for commits.

**Execution order:** 1, 2, 3, 4, 5, **8**, 6, 7, 9, 10, 11, 12, 13, 14, 15. Task 8 (Vitest) runs before Tasks 6 and 7 because their tests need it; task numbers stay as written to keep references stable.

## Review Focus

1. Running `npm install` or `yarn` in the repo. Expected: fails immediately with a message naming pnpm.
2. Starting or building with any of the four env vars missing or empty. Expected: a clear error naming the variable, at startup/build, not a runtime crash later.
3. Database unreachable. Expected: `GET /api/health` returns 503 with `{"db":"down"}`, the process stays up.
4. Unknown API path, wrong method, or trailing slash (`/api/nope`, `POST /api/health`, `/api/health/`). Expected: JSON `{"error":"not_found"}` or 405 JSON, never the Next.js HTML 404.
5. A fresh clone with only the four env vars. Expected: `pnpm install && pnpm verify` succeeds.

---

## Task 1: Agent access rules and project rules

**Files:**
- Create: `.claude/settings.json`, `CLAUDE.md`, `.gitignore` (replace if it exists), `scripts/check-agent-setup.mjs`
- Create (symlinks): `.claude/docs` -> `../docs`, `.claude/superpowers` -> `../docs/superpowers`

**Interfaces:**
- Produces: `node scripts/check-agent-setup.mjs` exits 0 when setup is correct (used by `pnpm verify` in Task 12).

- [ ] **Step 1: Write `scripts/check-agent-setup.mjs`** (exits 1 with a message per problem). It asserts: `.claude/settings.json` parses and `permissions.deny` contains `Read(./.next/**)`, `Read(./node_modules/**)`, `Read(./coverage/**)`, `Read(./playwright-report/**)`, `Read(./test-results/**)`, `Read(./.vercel/**)`; `.claude/docs` and `.claude/superpowers` are symlinks that resolve to existing directories; `CLAUDE.md` exists; `.gitignore` lists `.next`, `node_modules`, `.vercel`, `.env*` (except `.env.example`), `coverage`, `playwright-report`, `test-results`.
- [ ] **Step 2: Run it to see it fail**

Run: `node scripts/check-agent-setup.mjs`
Expected: exit 1 listing every missing item.

- [ ] **Step 3: Create the files.** `.claude/settings.json` with the six `Read` deny rules plus matching `Grep(...)`/`Glob(...)` patterns and Bash deny patterns for `cat|head|tail|rg|grep` on `.next` and `node_modules` (Bash deny matching is best effort, so the Read rules are the real control). `CLAUDE.md`: stack summary, the Global Constraints above in short form, key commands (`pnpm verify`, `pnpm test`, `pnpm e2e`), "read `docs/figma-design/README.md` before touching UI", "use grep on `docs/figma-design/nodes/`, never read those files whole". Create the two symlinks with `ln -s`.
- [ ] **Step 4: Run it to see it pass**

Run: `node scripts/check-agent-setup.mjs`
Expected: exit 0, prints "agent setup ok".

- [ ] **Step 5: Commit** `chore: agent access rules, CLAUDE.md, docs symlinks`

## Task 2: `.mcp.json`

**Files:**
- Create: `.mcp.json`, `scripts/check-mcp-config.mjs`

**Interfaces:**
- Produces: `.mcp.json` with servers `next-devtools`, `shadcn`, `chrome-devtools`, `figma-desktop`; checker used by `pnpm verify`.

- [ ] **Step 1: Write `scripts/check-mcp-config.mjs`** asserting `.mcp.json` parses and contains exactly these four server keys with: `next-devtools` command `npx` args `["-y","next-devtools-mcp@latest"]`; `shadcn` command `npx` args `["shadcn@latest","mcp"]`; `chrome-devtools` command `npx` args `["-y","chrome-devtools-mcp@latest"]`; `figma-desktop` `{"type":"http","url":"http://127.0.0.1:3845/mcp"}`.
- [ ] **Step 2: Run it, expect failure** (`.mcp.json` missing).
- [ ] **Step 3: Create `.mcp.json`** to satisfy the checker. Confirm the shadcn entry with `pnpm dlx shadcn@latest mcp init --help` and use the form it documents if it differs.
- [ ] **Step 4: Run the checker, expect exit 0.** Then confirm the Figma desktop server answers: `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3845/mcp` returns 400 or 200 with Figma desktop open (it answers, no auth). Note the result in `docs/tooling.md`.
- [ ] **Step 5: Commit** `chore: project MCP servers`

## Task 3: Install agent skills under `.claude/skills`

**Files:**
- Create: `.claude/skills/*` (installed), `.claude/skills/README.md`, `skills-lock.json`

**Interfaces:**
- Produces: installed skills for GitHub (`gh` workflows), shadcn/ui, Next.js and React best practices, Better Auth, Hono, Drizzle, Playwright; a README listing each skill, its source repo and why.

- [ ] **Step 1: Find candidates**: for each of `github`, `shadcn`, `next.js best practices`, `better auth`, `hono`, `drizzle`, `playwright` run `pnpm dlx skills@latest find <query>`; pick the entry from the official owner or maintained org (for example `vercel-labs/agent-skills`), never an unknown personal repo without reading its `SKILL.md`.
- [ ] **Step 2: Install** each with `pnpm dlx skills@latest add <owner/repo>` from the repo root. If the CLI installs to a different folder than `.claude/skills`, move them to `.claude/skills` (symlink back if the CLI needs its own path).
- [ ] **Step 3: Verify**

Run: `pnpm dlx skills@latest ls` and `ls .claude/skills`
Expected: every skill from step 1 is listed, each folder has a `SKILL.md`.

- [ ] **Step 4: Write `.claude/skills/README.md`** (skill, source, purpose). Do not install skills that duplicate each other.
- [ ] **Step 5: Commit** `chore: install agent skills`

## Task 4: Next.js scaffold with strict TypeScript and lint

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `.prettierrc`, `src/app/layout.tsx`, `src/app/page.tsx`, `scripts/guard-package-manager.mjs`
- Modify: none

**Interfaces:**
- Produces: scripts `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `format`; `packageManager` field; `preinstall` guard.

- [ ] **Step 1: Write the failing check** `scripts/guard-package-manager.mjs` (exits 1 unless `npm_config_user_agent` starts with `pnpm/`, message "Use pnpm"). Run `npm_config_user_agent=npm/10 node scripts/guard-package-manager.mjs`; expect exit 1.
- [ ] **Step 2: Scaffold** with `pnpm create next-app@latest . --ts --eslint --tailwind --app --src-dir --import-alias "@/*" --use-pnpm --turbopack --yes`. If it refuses because the directory is not empty, scaffold into a scratch directory and copy the generated files in, keeping `docs/`, `.claude/`, `.mcp.json`, `scripts/`.
- [ ] **Step 3: Configure**: add `"packageManager": "pnpm@<installed version>"`, `"engines": {"node": ">=20.9"}`, `"preinstall": "node scripts/guard-package-manager.mjs"`; set `tsconfig` `strict` and `noUncheckedIndexedAccess`; add `typecheck`, `format` scripts and Prettier; replace the default home page with an empty placeholder (`<main />`). Remove default demo assets.
- [ ] **Step 4: Verify**

Run: `pnpm lint && pnpm typecheck && pnpm build`
Expected: all pass. Also `npm install` fails with "Use pnpm".

- [ ] **Step 5: Commit** `chore: scaffold Next.js app with pnpm guard`

## Task 5: shadcn/ui with `--pointer`

**Files:**
- Create: `components.json`, `src/shared/ui/` (shadcn target), updated global CSS

**Interfaces:**
- Produces: shadcn configured with aliases pointing `ui` to `@/shared/ui`, `lib` to `@/shared/lib`, `utils` to `@/shared/lib/utils`; the `cn()` helper at `src/shared/lib/utils.ts`.

- [ ] **Step 1: Run** `pnpm dlx shadcn@latest init --pointer --base radix --template next --yes` (flags verified against shadcn 4.23: `--pointer` enables pointer cursor for buttons; `--base` accepts `base`, `radix`, `aria`; radix chosen as the mature option, recorded as a decision in `docs/tooling.md`).
- [ ] **Step 2: Adjust** `components.json` aliases to the paths above, set the icon library to Hugeicons if the CLI offers it (otherwise install `@hugeicons/react` and `@hugeicons/core-free-icons` and note it), and move generated files if the CLI placed them elsewhere.
- [ ] **Step 3: Add one component** to prove the pipeline: `pnpm dlx shadcn@latest add button`. No separate test is needed here; the verification step below (lint, typecheck, build) proves the pipeline.
- [ ] **Step 4: Verify** `pnpm lint && pnpm typecheck && pnpm build` pass and the Button source contains the pointer cursor class.
- [ ] **Step 5: Commit** `chore: shadcn/ui with pointer cursor`

## Task 6: Feature-based structure and boundary lint

**Files:**
- Create: `src/features/.gitkeep`, `src/server/.gitkeep`, `src/shared/lib/.gitkeep`, `src/styles/.gitkeep`, `tests/lint/boundaries.test.ts` (Vitest comes from Task 8, which runs first)
- Modify: `eslint.config.mjs`

**Interfaces:**
- Produces: ESLint rules (via `eslint-plugin-boundaries`): `shared` cannot import `features`; `features` cannot import another feature's non-`index` files; `app` may import `features`/`shared`/`server`; `features` cannot import `app`. Rule that bans `process.env` outside `src/server/env.ts`.

- [ ] **Step 1: Write the failing test** `tests/lint/boundaries.test.ts` using the ESLint Node API (`new ESLint()` then `lintText`) with these cases: `[ARCH-001]` shared importing `@/features/exp` reports `boundaries/element-types`; `[ARCH-002]` feature `a` importing `@/features/b/components/x` reports a violation while importing `@/features/b` does not; `[ARCH-003]` reading `process.env.FOO` in `src/features/a/x.ts` reports `no-restricted-properties`; `[ARCH-004]` `src/server/env.ts` may read `process.env`.
- [ ] **Step 2: Run it (`pnpm test tests/lint`) and see it fail.**
- [ ] **Step 3: Implement the rules** in `eslint.config.mjs` and create the folders.
- [ ] **Step 4: Run it and see it pass.**
- [ ] **Step 5: Commit** `chore: feature structure and boundary lint`

## Task 7: Environment module (four variables)

**Files:**
- Create: `src/server/env.ts`, `.env.example`, `src/server/env.test.ts`

**Interfaces:**
- Produces: `parseEnv(source: Record<string, string | undefined>): Env` and `env: Env`, where `Env = { BETTER_AUTH_SECRET: string; BETTER_AUTH_URL: string; NEXT_PUBLIC_SITE_URL: string; DATABASE_URL: string }`. `BETTER_AUTH_SECRET` must be at least 32 characters; both URLs must parse as `http(s)` URLs without trailing slash after normalization; `DATABASE_URL` must start with `postgres`.

- [ ] **Step 1: Write failing tests** `[ENV-001]` all four valid parse; `[ENV-002..005]` each variable missing throws an error whose message contains that variable name; `[ENV-006]` empty string and a 10-char secret throw; `[ENV-007]` a malformed URL throws; `[ENV-008]` extra unknown variables are ignored.
- [ ] **Step 2: Run, expect FAIL** (`pnpm vitest run src/server/env.test.ts`).
- [ ] **Step 3: Implement with Zod**; `env` is parsed lazily on first access so build-time imports in tests do not crash; `next.config.ts` imports the module so missing variables fail the build with the variable name.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat: validated environment module`

## Task 8: Vitest, test conventions and spec-coverage script

**Files:**
- Create: `vitest.config.ts`, `vitest.setup.ts`, `scripts/check-spec-coverage.mjs`, `scripts/__fixtures__/specs/EXP/spec.md`, `scripts/__fixtures__/tests/*.test.ts`, `scripts/check-spec-coverage.test.ts`, `docs/testing.md`

**Interfaces:**
- Produces: Vitest projects `unit` (node) and `dom` (jsdom, Testing Library, `vitest-axe`); `findUncovered(opts: { specGlob: string; testGlob: string }): Promise<{ id: string; spec: string }[]>`; CLI `pnpm check:spec-coverage` exiting 1 if any case id from `docs/features/*/spec.md` (lines starting `- **CODE-NNN**`) has no test file containing `[CODE-NNN]`.

- [ ] **Step 1: Install** `vitest`, `@vitest/coverage-v8`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `vitest-axe`; add scripts `test`, `test:watch`, `check:spec-coverage`.
- [ ] **Step 2: Write failing tests** for `findUncovered` using the fixtures: `[TOOL-001]` a spec with `EXP-001` and `EXP-002` and tests mentioning only `[EXP-001]` returns `[{id:'EXP-002',...}]`; `[TOOL-002]` full coverage returns `[]`; `[TOOL-003]` ids in `.skip`/`.todo` tests do not count as covered; `[TOOL-004]` duplicate ids across specs are reported as an error.
- [ ] **Step 3: Implement** `scripts/check-spec-coverage.mjs`; `[TOOL-003]` means a regex check rejects `it.skip`, `test.skip`, `it.todo` on matching lines.
- [ ] **Step 4: Run** `pnpm test` and `pnpm check:spec-coverage`. Expected: tests pass; the CLI passes (no feature specs exist yet, so nothing is uncovered).
- [ ] **Step 5: Write `docs/testing.md`**: layers, naming `[CODE-NNN] ...`, how to run each layer, the Definition of Done.
- [ ] **Step 6: Commit** `test: vitest setup and spec-coverage check`

## Task 9: Playwright with four viewports and Figma baseline path

**Files:**
- Create: `playwright.config.ts`, `e2e/support/viewports.ts`, `e2e/smoke.spec.ts`, `e2e/figma-baseline/.gitkeep`

**Interfaces:**
- Produces: projects `desktop-1920` (1920x1080), `desktop-1440` (1440x900), `tablet-768` (768x1024), `mobile-390` (390x844, mobile emulation); `snapshotPathTemplate` set to `e2e/figma-baseline/{projectName}/{arg}{ext}`; default screenshot options `animations: "disabled"`, `caret: "hide"`; `webServer` runs `pnpm build && pnpm start` on port 3100.

- [ ] **Step 1: Write failing test** `e2e/smoke.spec.ts` `[ARCH-010] home responds 200 with a main landmark at every viewport` (runs once per project).
- [ ] **Step 2: Run** `pnpm exec playwright install chromium` then `pnpm e2e`; expect FAIL before config exists.
- [ ] **Step 3: Implement the config** per Interfaces; add `e2e` script.
- [ ] **Step 4: Run `pnpm e2e`; expect 4 passing (one per viewport).**
- [ ] **Step 5: Commit** `test: playwright with four viewports`

## Task 10: Database (Neon, Drizzle) and test database

**Files:**
- Create: `drizzle.config.ts`, `src/server/db/client.ts`, `src/server/db/schema.ts` (empty export), `src/server/db/health.ts`, `src/server/db/health.test.ts`, `.env.test.example`

**Interfaces:**
- Produces: `getDb(): Db` (Drizzle over the Neon serverless driver, created once per process); `checkDb(): Promise<boolean>` (runs `select 1`, returns false on any error, never throws); scripts `db:generate`, `db:migrate`, `db:studio`.

- [ ] **Step 1: Create a test branch** on the existing Neon project through the Neon MCP (`create_branch`, name `test`), take its connection string and put it in the local, git-ignored `.env.test` as `TEST_DATABASE_URL` (test-only, never deployed).
- [ ] **Step 2: Write failing tests** `[DB-001]` `checkDb()` returns true against `TEST_DATABASE_URL`; `[DB-002]` `checkDb()` returns false (and resolves quickly) with an invalid host; `[DB-003]` `getDb()` returns the same instance on repeated calls.
- [ ] **Step 3: Implement** with `drizzle-orm` and `@neondatabase/serverless`; `checkDb` accepts an optional connection string for testing.
- [ ] **Step 4: Run** `pnpm test src/server/db`; expect PASS. Then `pnpm db:generate` produces no migration (empty schema) without error.
- [ ] **Step 5: Commit** `feat: drizzle and neon client with health check`

## Task 11: Hono mounted in Next, health route

**Files:**
- Create: `src/server/app.ts`, `src/app/api/[[...route]]/route.ts`, `src/server/app.test.ts`, `src/shared/lib/api-client.ts`

**Interfaces:**
- Consumes: `checkDb` from Task 10.
- Produces: `app: Hono` with base path `/api`; `export type AppType = typeof routes`; route `GET /api/health` returning 200 `{"status":"ok","db":"up"}` or 503 `{"status":"degraded","db":"down"}`; `app.notFound` returns 404 `{"error":"not_found"}` JSON; `app.onError` returns 500 `{"error":"internal"}` without leaking messages; route file exports `GET, POST, PUT, PATCH, DELETE` via `handle(app)` from `hono/vercel`; `createApiClient(baseUrl: string)` returns `hc<AppType>(baseUrl)`.

- [ ] **Step 1: Write failing tests** with `app.request()`: `[API-001]` health 200 when `checkDb` is mocked true; `[API-002]` 503 with `db:"down"` when false; `[API-003]` `/api/nope` is 404 JSON; `[API-004]` `POST /api/health` is 404 or 405 JSON; `[API-005]` `/api/health/` behaves like `/api/health` (strict mode off); `[API-006]` a handler that throws returns 500 JSON with no stack; `[API-007]` responses carry `content-type: application/json`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** the files above; set `export const runtime = "nodejs"` and `dynamic = "force-dynamic"` in the route file.
- [ ] **Step 4: Run tests; then** `pnpm build && pnpm start` and `curl -i localhost:3000/api/health` and `curl -i localhost:3000/api/nope`; expect 200 and JSON 404.
- [ ] **Step 5: Commit** `feat: hono api mounted in next with health route`

## Task 12: `pnpm verify` and CI

**Files:**
- Modify: `package.json`
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Produces: `pnpm verify` = `check-agent-setup`, `check-mcp-config`, `lint`, `typecheck`, `test`, `check:spec-coverage`, `build` in that order, failing fast; CI runs `pnpm install --frozen-lockfile && pnpm verify` and `pnpm e2e`.

- [ ] **Step 1: Add the script and workflow** (Node 22, pnpm via Corepack, env vars from repository secrets for the four variables plus `TEST_DATABASE_URL`).
- [ ] **Step 2: Verify from a clean clone**

Run: `git clone . /tmp/plinth-verify && cd /tmp/plinth-verify && pnpm install && pnpm verify` (with the four env vars exported)
Expected: all steps pass. Delete the temporary clone afterward.

- [ ] **Step 3: Verify failure modes:** unset `DATABASE_URL` and run `pnpm build`; expect the build to fail naming `DATABASE_URL`.
- [ ] **Step 4: Commit** `chore: verify script and CI`

## Task 13: Figma tooling (node index refresh)

**Files:**
- Create: `scripts/figma/mcp-client.mjs`, `scripts/figma/build-node-index.mjs`, `scripts/figma/build-node-index.test.ts`, `scripts/figma/__fixtures__/page.xml`, `docs/tooling.md` (section)

**Interfaces:**
- Produces: `callFigmaTool(name: string, args: object): Promise<unknown>` (MCP over HTTP to `http://127.0.0.1:3845/mcp`: initialize, send `notifications/initialized`, then `tools/call`); `renderNodeIndex(xml: string, pageName: string): { markdown: string; count: number }`; CLI `pnpm figma:index` rewriting `docs/figma-design/nodes/*.md` and `README.md`.

- [ ] **Step 1: Write failing tests** `[TOOL-010]` `renderNodeIndex` on the fixture lists every `frame|section|symbol|instance` with id, name and size and omits text/vector nodes; `[TOOL-011]` nesting indentation matches depth; `[TOOL-012]` the returned `count` equals the number of listed lines; `[TOOL-013]` names with `&amp;` are unescaped.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** by porting the logic used to produce the current `docs/figma-design/nodes/` files; the page list (name to node id) comes from `get_metadata` without a node id.
- [ ] **Step 4: Run tests; then run `pnpm figma:index`** with Figma desktop open and confirm `git diff --stat docs/figma-design/nodes` shows no change when the Figma file has not changed.
- [ ] **Step 5: Commit** `chore: figma node index tooling`

## Task 14: React Bits install notes (research only)

**Files:**
- Create: `docs/features/cover-backgrounds/install-notes.md`

**Interfaces:**
- Produces: the confirmed install method for React Bits backgrounds (registry/CLI command pattern or manual copy), the dependency list per background, and a first-pass mapping table from the 64 Figma "Cover BG / ..." names (from `docs/figma-design/nodes/03-components.md`) to React Bits component names, with unmatched names listed separately.

- [ ] **Step 1: Read** https://reactbits.dev/c/backgrounds and its installation docs; record the exact TypeScript + Tailwind install command pattern.
- [ ] **Step 2: Fill the mapping table**; mark any Figma name without a React Bits match as "unmatched, ask owner".
- [ ] **Step 3: Verify by dry run** in a scratch copy of the repo (not the real one): install one background, run `pnpm build`, then discard the scratch copy. Record the dependencies it added.
- [ ] **Step 4: Commit** `docs: react bits install notes and name mapping`

## Task 15: Vercel link and preview deploy

**Files:**
- Create: `.vercel/` (git-ignored), `docs/deployment.md`

**Interfaces:**
- Produces: a Vercel project linked to the repo with the four env vars set for Preview and Production; a preview URL serving `/api/health`.

- [ ] **Step 1: Link** with the Vercel MCP or `pnpm dlx vercel link`; create the project if none exists (ask the owner for the project name and team).
- [ ] **Step 2: Set env vars** (`BETTER_AUTH_SECRET` generated with `openssl rand -base64 48`; `DATABASE_URL` from the Neon main branch; URLs set to the preview/production domains). Never print secret values in logs or docs.
- [ ] **Step 3: Deploy a preview** and verify

Run: `curl -s https://<preview-url>/api/health`
Expected: `{"status":"ok","db":"up"}`, and `/api/nope` returns JSON 404.

- [ ] **Step 4: Write `docs/deployment.md`** (variables, how to rotate `BETTER_AUTH_SECRET`, how to add a domain, how preview and production differ).
- [ ] **Step 5: Commit** `docs: deployment notes`

---

## Self-review (spec coverage)

- Requirements 1, 2, 3 (Next, Hono mount, shadcn `--pointer`): Tasks 4, 11, 5. Requirement 14 (`.mcp.json`): Task 2. 15, 16, 17 (`.claude` references, skills, access rules): Tasks 1 and 3. 18 and 19 (English docs, testing infrastructure and traceability): Tasks 8, 9, 12. 21 (design system first): starts in Phase 1.
- Requirements 4 to 10, 12, 13 are implemented in Phases 1 to 3 (Better Auth, nuqs, Zustand, SEO, rate limit, rendering, Lenis and Motion) and are not part of Phase 0.
- Env constraint (four variables): Task 7 and Task 15. R2/React Bits groundwork: Task 14; R2 itself is Phase 2 to 3.
- Names checked for consistency: `parseEnv`/`env` (Task 7), `getDb`/`checkDb` (Task 10, used in Task 11), `findUncovered` (Task 8, used by `pnpm verify` in Task 12).
