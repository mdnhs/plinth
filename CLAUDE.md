# Plinth

Portfolio website plus its own CMS admin, built pixel-perfect from the Plinth Figma file.
Design: `docs/superpowers/specs/2026-11-24-plinth-platform-design.md`. Roadmap: `docs/superpowers/plans/2026-11-24-plinth-master-plan.md`.

## Stack
Next.js (App Router) + TypeScript strict, Hono for every `/api/*` route (mounted in Next), Better Auth (TOTP), Neon Postgres + Drizzle, Cloudflare R2 for images, nuqs, Zustand, Tiptap, Lenis, Motion, shadcn/ui (`--pointer`), Tailwind v4, Vitest, Playwright, pnpm.

## Rules
- pnpm only. Only four deployment env vars: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_SITE_URL`, `DATABASE_URL`. Anything else is stored in the database and edited in the admin.
- Pages use Next file routing; all API routes are Hono. No separate backend.
- Server component by default. A client component needs a one-line reason comment.
- Never hardcode user-visible content or settings; sample data lives in seed scripts only.
- Feature-based folders: features import each other only through `index.ts` (server-safe) or `client.ts(x)` (the `"use client"` barrel, so client code never pulls server-only modules); `shared` never imports `features`.
- UI must equal Figma exactly. Before touching UI read `docs/figma-design/README.md`. Search `docs/figma-design/nodes/` with grep; never read those files whole. If a needed node is missing, ask the owner for its link.
- Every feature has `docs/features/<feature>/spec.md` with numbered cases (`EXP-001`); each case needs a test named `[EXP-001] ...`.
- Docs are written in English. Do not read `.next`, `node_modules` or build/test output.

## Commands
- `pnpm verify` runs all checks. `pnpm test` unit tests. `pnpm e2e` Playwright. `pnpm check:spec-coverage` spec/test traceability.

## Git and deploys
- Use a branch per phase or feature (`phase-N/...`, `feat/...`); never work straight on `main` once it has history. Details: `docs/git-workflow.md`.
- Never deploy in the middle of a phase and do not deploy repeatedly. Deploy once when a phase is finished or when the owner asks.
- Commit only when the owner asks.
