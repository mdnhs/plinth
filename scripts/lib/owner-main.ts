import { Writable } from "node:stream";
import { createInterface } from "node:readline";
import { eq } from "drizzle-orm";
import { createAuth } from "../../src/features/auth/server/auth";
import { createOwner, resetOwner } from "../../src/features/auth/server/owner-admin";
import {
  assertExplicitTarget,
  runOwnerCommand,
  type OwnerCliIo,
} from "../../src/features/auth/server/owner-cli";
import { createDb } from "../../src/server/db/client";
import { parseEnv } from "../../src/server/env";
import { siteSettings } from "../../src/server/db/schema";

/** Prompts on the terminal; the hidden variant swallows every echoed character. */
function terminalIo(): { io: OwnerCliIo; close: () => void } {
  let muted = false;
  const output = new Writable({
    write(chunk, _encoding, callback) {
      if (!muted) process.stdout.write(chunk);
      callback();
    },
  });
  const rl = createInterface({
    input: process.stdin,
    output,
    terminal: Boolean(process.stdin.isTTY),
  });
  // Lines are queued, so piped input (several lines arriving at once) is not lost between prompts.
  const lines: string[] = [];
  const waiting: Array<(line: string | undefined) => void> = [];
  let closed = false;
  rl.on("line", (line) => (waiting.shift() ?? ((l) => lines.push(l as string)))(line));
  rl.on("close", () => {
    closed = true;
    for (const resolve of waiting.splice(0)) resolve(undefined);
  });
  const question = (text: string) =>
    new Promise<string>((resolve, reject) => {
      output.write(text);
      const done = (line: string | undefined) =>
        line === undefined
          ? reject(new Error("input ended before all answers were given"))
          : resolve(line);
      const queued = lines.shift();
      if (queued !== undefined) done(queued);
      else if (closed) done(undefined);
      else waiting.push(done);
    });
  const io: OwnerCliIo = {
    ask: (text) => question(text),
    askHidden: async (text) => {
      process.stdout.write(text);
      muted = true;
      try {
        return await question("");
      } finally {
        muted = false;
        process.stdout.write("\n");
      }
    },
    print: (line) => console.log(line),
  };
  return { io, close: () => rl.close() };
}

/** Entry point of scripts/owner-create.ts and scripts/owner-reset.ts. Prints only the database host. */
export async function ownerMain(kind: "create" | "reset"): Promise<void> {
  const terminal = terminalIo();
  let pool: { end: () => Promise<void> } | undefined;
  try {
    assertExplicitTarget(process.execArgv, process.env);
    const env = parseEnv(process.env);
    console.log(`owner:${kind} on host ${new URL(env.DATABASE_URL).host}`);
    const created = createDb(env.DATABASE_URL);
    pool = created.pool;
    const { db } = created;
    const auth = createAuth({
      db,
      secret: env.BETTER_AUTH_SECRET,
      baseURL: env.BETTER_AUTH_URL,
      trustedOrigins: [env.NEXT_PUBLIC_SITE_URL],
      production: false,
    });
    // Authenticator-app label: the stored site title when the settings row exists, else the default.
    const [settings] = await db
      .select({ title: siteSettings.title })
      .from(siteSettings)
      .where(eq(siteSettings.id, 1))
      .catch(() => []);
    const deps = { auth, db, issuer: settings?.title };
    await runOwnerCommand(kind, process.argv.slice(2), terminal.io, {
      createOwner: (input) => createOwner(input, deps),
      resetOwner: (input) => resetOwner(input, deps),
    });
  } catch (error) {
    console.error(
      `owner:${kind} failed: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    process.exitCode = 1;
  } finally {
    terminal.close();
    await pool?.end().catch(() => {});
  }
}
