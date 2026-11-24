# Git and deployment workflow

## Branches
- `main` is always releasable. Nothing is committed to it directly once it has history.
- One branch per phase or feature slice, cut from `main`: `phase-1/design-foundation`, `feat/experience`, `fix/<short-name>`.
- Merge to `main` through a pull request after `pnpm verify` and `pnpm e2e` pass. Squash or rebase-merge, no merge noise.
- Commits are small and use Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`). Commit only when the owner asks.

## Deployment
- **No deploys in the middle of a phase.** Work, test and review locally (`pnpm verify`, `pnpm e2e`).
- Deploy once per finished phase (or when the owner asks): a preview first, check it, then production if wanted.
- Do not push work-in-progress branches that trigger Vercel builds; the Vercel project is connected to GitHub, so a push can create a deployment.
- Database changes are tried on a Neon branch (`test`, `preview`) before `production`.
