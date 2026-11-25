import { parseArgs, parseEnv as parseEnvFile } from "node:util";
import { parseEnv, type Env } from "@/server/env";
import { MIN_PASSWORD_LENGTH, OwnerError, type OwnerEnrolment } from "./owner-admin";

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

export type OwnerFlags = {
  email?: string;
  password?: string;
  "env-file"?: string;
  "env-process"?: boolean;
  "confirm-host"?: string;
};

export function parseOwnerArgs(kind: Kind, argv: string[]): OwnerFlags {
  const shared = {
    password: { type: "string" },
    "env-file": { type: "string" },
    "env-process": { type: "boolean" },
    "confirm-host": { type: "string" },
  } as const;
  try {
    const { values } = parseArgs({
      args: argv,
      strict: true,
      allowPositionals: false,
      options: kind === "create" ? { email: { type: "string" }, ...shared } : shared,
    });
    return values as OwnerFlags;
  } catch (error) {
    // parseArgs messages name only options, never values.
    throw new OwnerError(error instanceof Error ? error.message : "invalid arguments");
  }
}

/**
 * The target database comes only from the file named by `--env-file <path>` (or, for the guarded test helper,
 * `--env-process`, which reads the environment its parent built). A DATABASE_URL exported in the user's shell is
 * never consulted for `--env-file`, and with neither flag the script refuses.
 */
export function resolveOwnerEnv(
  flags: OwnerFlags,
  deps: { readFile: (path: string) => string; processEnv: Record<string, string | undefined> },
): Record<string, string | undefined> {
  const file = flags["env-file"];
  if (file !== undefined && flags["env-process"]) {
    throw new OwnerError("Use either --env-file or --env-process, not both");
  }
  if (file !== undefined) {
    let text: string;
    try {
      text = deps.readFile(file);
    } catch {
      throw new OwnerError(`Cannot read the env file ${file}`);
    }
    return parseEnvFile(text);
  }
  if (flags["env-process"]) return deps.processEnv;
  throw new OwnerError(
    "Name the target database with --env-file <path> (for example `pnpm owner:create`, which passes --env-file .env.local)",
  );
}

/** Expected refusals print their message; anything else only its class and code (drizzle messages carry parameters). */
export function describeError(error: unknown): string {
  if (error instanceof OwnerError) return error.message;
  const codeOf = (e: unknown): string | undefined => {
    const code = (e as { code?: unknown } | null)?.code;
    return typeof code === "string" || typeof code === "number" ? String(code) : undefined;
  };
  const code = codeOf(error) ?? codeOf((error as { cause?: unknown } | null)?.cause);
  const name = error instanceof Error ? error.name : "non-error";
  return `Unexpected failure (${name}${code ? `, code ${code}` : ""}); the error text is withheld on purpose`;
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
    throw new OwnerError(`The password must be at least ${MIN_PASSWORD_LENGTH} characters long`);
  }
  return password;
}

async function promptPassword(io: OwnerCliIo): Promise<string> {
  const first = await io.askHidden("Password (at least 12 characters, hidden): ");
  checkPassword(first);
  const again = await io.askHidden("Repeat the password: ");
  if (first !== again) throw new OwnerError("The passwords do not match");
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

export type OwnerScriptDeps = {
  argv: string[];
  processEnv: Record<string, string | undefined>;
  readFile: (path: string) => string;
  io: OwnerCliIo;
  /** True when stdin is a terminal, so the host can be typed to confirm. */
  interactive: boolean;
  /** Opens the database named by `env` and returns the operations plus a closer. */
  connect: (env: Env) => Promise<{ ops: OwnerOps; close: () => Promise<void> }>;
};

/**
 * Whole flow of `pnpm owner:*`: resolve the target from the named env file, print only its host, require the host
 * to be confirmed (`--confirm-host <host>` or typing it on a terminal), then prompt and run. Returns the exit code.
 */
export async function runOwnerScript(kind: Kind, deps: OwnerScriptDeps): Promise<number> {
  const { io } = deps;
  let close: (() => Promise<void>) | undefined;
  try {
    const flags = parseOwnerArgs(kind, deps.argv);
    const source = resolveOwnerEnv(flags, deps);
    let env: Env;
    try {
      env = parseEnv(source);
    } catch (error) {
      throw new OwnerError(error instanceof Error ? error.message : "invalid environment");
    }
    const host = new URL(env.DATABASE_URL).host;
    io.print(`owner:${kind} on host ${host}`);
    const confirmed = flags["confirm-host"];
    if (confirmed !== undefined) {
      if (confirmed.toLowerCase() !== host.toLowerCase()) {
        throw new OwnerError("--confirm-host does not match the database host above");
      }
    } else if (deps.interactive) {
      const typed = (await io.ask(`Type the host above to continue: `)).trim();
      if (typed.toLowerCase() !== host.toLowerCase()) throw new OwnerError("Host not confirmed");
    } else {
      throw new OwnerError(
        "Confirm the target with --confirm-host <host above> (no terminal to ask)",
      );
    }
    const connection = await deps.connect(env);
    close = connection.close;
    await runOwnerCommand(kind, deps.argv, io, connection.ops);
    return 0;
  } catch (error) {
    io.print(`owner:${kind} failed: ${describeError(error)}`);
    return 1;
  } finally {
    await close?.().catch(() => {});
  }
}
