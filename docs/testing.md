# Testing

## Layers
| Layer | Tool | Where | Run |
|---|---|---|---|
| Unit and server | Vitest, project `unit` (node) | `src/**/*.test.ts`, `scripts/**/*.test.ts`, `tests/**/*.test.ts` | `pnpm test` |
| Components | Vitest, project `dom` (jsdom, Testing Library, vitest-axe) | `src/**/*.test.tsx` | `pnpm test` |
| End to end and visual | Playwright, four viewports (1920, 1440, 768, 390) | `e2e/` | `pnpm e2e` |
| Spec traceability | `scripts/check-spec-coverage.mjs` | `docs/features/*/spec.md` vs tests | `pnpm check:spec-coverage` |

## Case ids
Every feature spec (`docs/features/<feature>/spec.md`) lists cases as `- **EXP-001** description`. Each case needs at least one test whose name contains `[EXP-001]`. Skipped (`.skip`, `.todo`, `.fixme`, `xit`) tests do not count. Duplicate ids across specs fail the check.

## Definition of Done (per feature slice)
1. All case ids have a passing test (`pnpm check:spec-coverage`).
2. `pnpm verify` is green.
3. Visual tests pass at every size and theme the slice covers.
4. axe reports no violations on the slice's pages and components.
5. Metadata, Open Graph and JSON-LD are asserted for public pages.
6. Checked locally with the Chrome DevTools MCP against the local build. Deploys happen once per phase, not per slice (`docs/git-workflow.md`).

## Spec status
A feature spec starts with a `**Status: ...**` line. `draft` (waiting for the owner) and `in progress` (approved, being built) are not enforced by `pnpm check:spec-coverage`. Set `Status: done` when the slice is finished; from then on every case id must have a passing test, and the slice cannot be merged to `main` otherwise.
