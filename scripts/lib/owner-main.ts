import { readFileSync } from "node:fs";
import { Writable } from "node:stream";
import { createInterface } from "node:readline";
import { eq } from "drizzle-orm";
import { createAuth } from "../../src/features/auth/server/auth";
import { createOwner, resetOwner } from "../../src/features/auth/server/owner-admin";
import { runOwnerScript, type OwnerCliIo } from "../../src/features/auth/server/owner-cli";
import { createDb } from "../../src/server/db/client";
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

/** Entry point of scripts/owner-create.ts and scripts/owner-reset.ts; the flow itself is runOwnerScript. */
export async function ownerMain(kind: "create" | "reset"): Promise<void> {
  const terminal = terminalIo();
  try {
    process.exitCode = await runOwnerScript(kind, {
      argv: process.argv.slice(2),
      processEnv: process.env,
      readFile: (path) => readFileSync(path, "utf8"),
      io: terminal.io,
      interactive: Boolean(process.stdin.isTTY),
      connect: async (env) => {
        const { db, pool } = createDb(env.DATABASE_URL);
        const auth = createAuth({
          db,
          secret: env.BETTER_AUTH_SECRET,
          baseURL: env.BETTER_AUTH_URL,
          trustedOrigins: [env.NEXT_PUBLIC_SITE_URL],
          production: false,
        });
        // Authenticator-app label: the stored site title when the settings row exists, else the default.
        // A missing row is normal; a database error is not swallowed.
        const [settings] = await db
          .select({ title: siteSettings.title })
          .from(siteSettings)
          .where(eq(siteSettings.id, 1));
        const deps = { auth, db, issuer: settings?.title };
        return {
          ops: {
            createOwner: (input) => createOwner(input, deps),
            resetOwner: (input) => resetOwner(input, deps),
          },
          close: () => pool.end(),
        };
      },
    });
  } finally {
    terminal.close();
  }
}
