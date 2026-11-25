import { parseArgs } from "node:util";
import { MIN_PASSWORD_LENGTH, type OwnerEnrolment } from "./owner-admin";

export type OwnerCliIo = {
  /** Visible prompt (email). */
  ask: (question: string) => Promise<string>;
  /** Prompt whose answer is never echoed (password). */
  askHidden: (question: string) => Promise<string>;
  print: (line: string) => void;
};

export type OwnerOps = {
  createOwner: (input: { email: string; password: string }) => Promise<OwnerEnrolment>;
  resetOwner: (input: { password: string }) => Promise<OwnerEnrolment>;
};

type Kind = "create" | "reset";

export function parseOwnerArgs(kind: Kind, argv: string[]): { email?: string; password?: string } {
  const { values } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: false,
    options:
      kind === "create"
        ? { email: { type: "string" }, password: { type: "string" } }
        : { password: { type: "string" } },
  });
  return values;
}

/**
 * The owner scripts write to a database, so they never fall back to whatever DATABASE_URL happens to be set:
 * the target must be named by node's --env-file or by OWNER_TARGET=confirm (set by `pnpm owner:*:test`).
 */
export function assertExplicitTarget(
  execArgv: readonly string[],
  env: Record<string, string | undefined>,
): void {
  const explicit =
    env.OWNER_TARGET === "confirm" || execArgv.some((a) => a.startsWith("--env-file"));
  if (!explicit) {
    throw new Error(
      "Refusing to run without an explicit target database: use `pnpm owner:create` / `pnpm owner:reset` (they load .env.local), `pnpm owner:create:test` / `pnpm owner:reset:test` for the test branch, or set OWNER_TARGET=confirm.",
    );
  }
}

export function formatOwnerOutput(result: OwnerEnrolment): string[] {
  return [
    "",
    "Add this to your authenticator app (scan it as a QR code or enter the secret by hand):",
    result.otpauthUri,
    "",
    `Backup codes (each works once):`,
    ...result.backupCodes.map((code) => `  ${code}`),
    "",
    "WARNING: the TOTP secret and backup codes are shown once and cannot be shown again. Store them now.",
  ];
}

function checkPassword(password: string): string {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`The password must be at least ${MIN_PASSWORD_LENGTH} characters long`);
  }
  return password;
}

async function promptPassword(io: OwnerCliIo): Promise<string> {
  const first = await io.askHidden("Password (at least 12 characters, hidden): ");
  checkPassword(first);
  const again = await io.askHidden("Repeat the password: ");
  if (first !== again) throw new Error("The passwords do not match");
  return first;
}

/** Runs one owner command; throws with a message that never contains the password. */
export async function runOwnerCommand(
  kind: Kind,
  argv: string[],
  io: OwnerCliIo,
  ops: OwnerOps,
): Promise<void> {
  const flags = parseOwnerArgs(kind, argv);
  const email =
    kind === "create" ? (flags.email ?? (await io.ask("Owner email: ")).trim()) : undefined;
  const password =
    flags.password !== undefined ? checkPassword(flags.password) : await promptPassword(io);
  const result =
    kind === "create"
      ? await ops.createOwner({ email: email ?? "", password })
      : await ops.resetOwner({ password });
  for (const line of formatOwnerOutput(result)) io.print(line);
}
