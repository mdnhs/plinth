const agent = process.env.npm_config_user_agent ?? "";
if (!agent.startsWith("pnpm/")) {
  console.error(
    "This project uses pnpm only. Install it with `corepack enable` and run `pnpm install`.",
  );
  process.exit(1);
}
