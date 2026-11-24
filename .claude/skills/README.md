# Installed skills

Installed with `pnpm dlx skills@latest add <owner/repo@skill> -a claude-code -y`. Versions are tracked in `skills-lock.json` (restore with `pnpm dlx skills@latest install`).

| Skill | Source | Why |
|---|---|---|
| shadcn | shadcn-ui/ui | Official shadcn/ui skill: add, search and fix components |
| vercel-react-best-practices | vercel-labs/agent-skills | React and Next.js performance rules from Vercel |
| better-auth-best-practices | better-auth/skills | Better Auth server and client setup, sessions |
| better-auth-security-best-practices | better-auth/skills | Rate limiting, secrets, CSRF for auth |
| two-factor-authentication-best-practices | better-auth/skills | TOTP and backup codes (the project uses TOTP only) |
| hono | honojs/skills | Official Hono skill |
| neon-drizzle | neondatabase/ai-rules | Drizzle + Neon setup guidance |
| playwright-best-practices | currents-dev/playwright-best-practices-skill | Reliable Playwright tests |
| gh | cli/cli | GitHub CLI patterns (official gh repository) |

Not installed on purpose: `hono-jsx`, `hono-void` (not used). Skills run with agent permissions; each one was checked for piped shell downloads and `sudo`, none found.
