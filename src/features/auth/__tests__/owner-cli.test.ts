import { describe, expect, it, vi } from "vitest";
import {
  describeError,
  formatOwnerOutput,
  parseOwnerArgs,
  resolveOwnerEnv,
  runOwnerCommand,
  runOwnerScript,
  type OwnerCliIo,
  type OwnerOps,
} from "../server/owner-cli";

const SECRET_PASSWORD = "correct-horse-battery";
const result = {
  otpauthUri: "otpauth://totp/Plinth:o@example.test?secret=ABCDEF&issuer=Plinth",
  backupCodes: Array.from({ length: 10 }, (_, i) => `code-${i}`),
};

function io(answers: { text?: string[]; hidden?: string[] } = {}) {
  const out: string[] = [];
  const text = [...(answers.text ?? [])];
  const hidden = [...(answers.hidden ?? [])];
  const api: OwnerCliIo = {
    ask: vi.fn(async () => text.shift() ?? ""),
    askHidden: vi.fn(async () => hidden.shift() ?? ""),
    print: (line: string) => void out.push(line),
  };
  return { api, out };
}

describe("owner CLI", () => {
  it("[AUTH-010] create reads email and password from flags without prompting", async () => {
    const { api } = io();
    const createOwner = vi.fn(async () => result);
    await runOwnerCommand(
      "create",
      ["--email", "o@example.test", "--password", SECRET_PASSWORD],
      api,
      { createOwner, resetOwner: vi.fn() },
    );
    expect(createOwner).toHaveBeenCalledWith({
      email: "o@example.test",
      password: SECRET_PASSWORD,
    });
    expect(api.ask).not.toHaveBeenCalled();
    expect(api.askHidden).not.toHaveBeenCalled();
  });

  it("[AUTH-010] create prompts for the email visibly and the password hidden, twice, when flags are absent", async () => {
    const { api } = io({ text: ["o@example.test"], hidden: [SECRET_PASSWORD, SECRET_PASSWORD] });
    const createOwner = vi.fn(async () => result);
    await runOwnerCommand("create", [], api, { createOwner, resetOwner: vi.fn() });
    expect(api.ask).toHaveBeenCalledTimes(1);
    expect(api.askHidden).toHaveBeenCalledTimes(2);
    expect(createOwner).toHaveBeenCalledWith({
      email: "o@example.test",
      password: SECRET_PASSWORD,
    });
  });

  it("[AUTH-010] a password confirmation that does not match aborts before anything is created", async () => {
    const { api } = io({
      text: ["o@example.test"],
      hidden: [SECRET_PASSWORD, "other-password-123"],
    });
    const createOwner = vi.fn(async () => result);
    await expect(
      runOwnerCommand("create", [], api, { createOwner, resetOwner: vi.fn() }),
    ).rejects.toThrow(/do not match/);
    expect(createOwner).not.toHaveBeenCalled();
  });

  it("[AUTH-010] output shows the otpauth URI and all 10 backup codes once, with a shown-once warning", () => {
    const text = formatOwnerOutput(result).join("\n");
    expect(text).toContain(result.otpauthUri);
    for (const code of result.backupCodes) expect(text).toContain(code);
    expect(text).toMatch(/shown once/i);
  });

  it("[AUTH-011] reset takes only a password (flag or hidden prompt) and never an email", async () => {
    const flagged = io();
    const resetOwner = vi.fn(async () => result);
    await runOwnerCommand("reset", ["--password", SECRET_PASSWORD], flagged.api, {
      createOwner: vi.fn(),
      resetOwner,
    });
    expect(resetOwner).toHaveBeenCalledWith({ password: SECRET_PASSWORD });
    const prompted = io({ hidden: [SECRET_PASSWORD, SECRET_PASSWORD] });
    await runOwnerCommand("reset", [], prompted.api, { createOwner: vi.fn(), resetOwner });
    expect(prompted.api.ask).not.toHaveBeenCalled();
    expect(() => parseOwnerArgs("reset", ["--email", "x@example.test"])).toThrow();
  });

  it("[AUTH-012] the password is never printed, not even when the operation fails", async () => {
    const ok = io();
    await runOwnerCommand(
      "create",
      ["--email", "o@example.test", "--password", SECRET_PASSWORD],
      ok.api,
      { createOwner: async () => result, resetOwner: vi.fn() },
    );
    expect(ok.out.join("\n")).not.toContain(SECRET_PASSWORD);
    const failing = io();
    const error = await runOwnerCommand(
      "create",
      ["--email", "o@example.test", "--password", SECRET_PASSWORD],
      failing.api,
      {
        createOwner: async () => {
          throw new Error("An owner already exists");
        },
        resetOwner: vi.fn(),
      },
    ).catch((e: Error) => e.message);
    expect(String(error)).not.toContain(SECRET_PASSWORD);
    expect(failing.out.join("\n")).not.toContain(SECRET_PASSWORD);
  });

  it("[AUTH-012] a password shorter than 12 characters from a flag is rejected before the operation", async () => {
    const { api } = io();
    const createOwner = vi.fn(async () => result);
    await expect(
      runOwnerCommand("create", ["--email", "o@example.test", "--password", "short"], api, {
        createOwner,
        resetOwner: vi.fn(),
      }),
    ).rejects.toThrow(/at least 12/);
    expect(createOwner).not.toHaveBeenCalled();
  });
});

const HOST = "db.example.test";
const ENV_FILE = [
  `BETTER_AUTH_SECRET=${"s".repeat(40)}`,
  "BETTER_AUTH_URL=http://localhost:3000",
  "NEXT_PUBLIC_SITE_URL=http://localhost:3000",
  `DATABASE_URL=postgres://user:db-password-xyz@${HOST}/app`,
].join("\n");
const SHELL_ENV = {
  DATABASE_URL: "postgres://shell:shell-pw@shell-host.example.test/app",
  BETTER_AUTH_SECRET: "x".repeat(40),
  BETTER_AUTH_URL: "http://localhost:3000",
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
};

function script(
  argv: string[],
  opts: {
    interactive?: boolean;
    answers?: string[];
    ops?: Partial<OwnerOps>;
    files?: Record<string, string>;
  } = {},
) {
  const out: string[] = [];
  const answers = [...(opts.answers ?? [])];
  const hidden = [SECRET_PASSWORD, SECRET_PASSWORD];
  const connect = vi.fn(async (env: { DATABASE_URL: string }) => ({
    env,
    ops: {
      createOwner: vi.fn(async () => result),
      resetOwner: vi.fn(async () => result),
      ...opts.ops,
    } as OwnerOps,
    close: vi.fn(async () => {}),
  }));
  const files = opts.files ?? { ".env.local": ENV_FILE };
  const run = () =>
    runOwnerScript("create", {
      argv: ["--email", "o@example.test", ...argv],
      processEnv: SHELL_ENV,
      readFile: (path: string) => {
        if (!(path in files)) throw new Error(`ENOENT ${path}`);
        return files[path]!;
      },
      io: {
        ask: async () => answers.shift() ?? "",
        askHidden: async () => hidden.shift() ?? "",
        print: (line: string) => void out.push(line),
      },
      interactive: opts.interactive ?? false,
      connect,
    });
  return { run, out, connect };
}

describe("owner CLI target guard", () => {
  it("[AUTH-011] without --env-file (or --env-process) the script refuses and never connects", async () => {
    const { run, connect, out } = script(["--password", SECRET_PASSWORD]);
    expect(await run()).toBe(1);
    expect(connect).not.toHaveBeenCalled();
    expect(out.join("\n")).toMatch(/--env-file/);
  });

  it("[AUTH-011] DATABASE_URL is read from the named env file; a shell value is ignored", () => {
    const env = resolveOwnerEnv(
      { "env-file": ".env.local" },
      { readFile: () => ENV_FILE, processEnv: SHELL_ENV },
    );
    expect(env.DATABASE_URL).toContain(HOST);
    expect(env.DATABASE_URL).not.toContain("shell-host");
  });

  it("[AUTH-011] a missing env file or a file without DATABASE_URL fails closed", async () => {
    expect(() =>
      resolveOwnerEnv(
        { "env-file": "nope" },
        {
          readFile: () => {
            throw new Error("ENOENT");
          },
          processEnv: SHELL_ENV,
        },
      ),
    ).toThrow(/cannot read/i);
    const noUrl = script(
      ["--env-file", ".env.local", "--confirm-host", HOST, "--password", SECRET_PASSWORD],
      { files: { ".env.local": ENV_FILE.replace(/DATABASE_URL=.*/, "") } },
    );
    expect(await noUrl.run()).toBe(1);
    expect(noUrl.connect).not.toHaveBeenCalled();
    expect(noUrl.out.join("\n")).toMatch(/DATABASE_URL/);
    expect(noUrl.out.join("\n")).not.toContain("shell-host");
  });

  it("[AUTH-011] a non-interactive run without --confirm-host refuses", async () => {
    const { run, connect, out } = script([
      "--env-file",
      ".env.local",
      "--password",
      SECRET_PASSWORD,
    ]);
    expect(await run()).toBe(1);
    expect(connect).not.toHaveBeenCalled();
    expect(out.join("\n")).toContain(`on host ${HOST}`);
    expect(out.join("\n")).toMatch(/confirm/i);
  });

  it("[AUTH-011] --confirm-host that differs from the printed host refuses", async () => {
    const { run, connect } = script([
      "--env-file",
      ".env.local",
      "--confirm-host",
      "other.example.test",
      "--password",
      SECRET_PASSWORD,
    ]);
    expect(await run()).toBe(1);
    expect(connect).not.toHaveBeenCalled();
  });

  it("[AUTH-011] an interactive run must type the printed host; a wrong answer refuses", async () => {
    const wrong = script(["--env-file", ".env.local", "--password", SECRET_PASSWORD], {
      interactive: true,
      answers: ["nope"],
    });
    expect(await wrong.run()).toBe(1);
    expect(wrong.connect).not.toHaveBeenCalled();
    const right = script(["--env-file", ".env.local", "--password", SECRET_PASSWORD], {
      interactive: true,
      answers: [HOST],
    });
    expect(await right.run()).toBe(0);
    expect(right.connect).toHaveBeenCalledOnce();
  });

  it("[AUTH-011] with the matching --confirm-host it connects to the env file's database (not the shell's) and prints only the host", async () => {
    const { run, connect, out } = script([
      "--env-file",
      ".env.local",
      "--confirm-host",
      HOST,
      "--password",
      SECRET_PASSWORD,
    ]);
    expect(await run()).toBe(0);
    expect(connect.mock.calls[0]![0].DATABASE_URL).toContain(HOST);
    const text = out.join("\n");
    expect(text).toContain(`on host ${HOST}`);
    for (const secret of ["db-password-xyz", "postgres://", "s".repeat(40), SECRET_PASSWORD]) {
      expect(text).not.toContain(secret);
    }
  });

  it("[AUTH-012] --env-process (used by the guarded test helper) reads the process environment but still needs the host confirmed", async () => {
    const refused = script(["--env-process", "--password", SECRET_PASSWORD]);
    expect(await refused.run()).toBe(1);
    const ok = script([
      "--env-process",
      "--confirm-host",
      "shell-host.example.test",
      "--password",
      SECRET_PASSWORD,
    ]);
    expect(await ok.run()).toBe(0);
    expect(ok.connect.mock.calls[0]![0].DATABASE_URL).toContain("shell-host");
  });

  it("[AUTH-012] an unexpected failure prints a generic message with class and code, never the raw message", async () => {
    const leaky = Object.assign(
      new Error("insert into account (password) params: hash-abc token-123"),
      {
        code: "23505",
      },
    );
    const { run, out } = script(
      ["--env-file", ".env.local", "--confirm-host", HOST, "--password", SECRET_PASSWORD],
      {
        ops: {
          createOwner: async () => {
            throw leaky;
          },
        },
      },
    );
    expect(await run()).toBe(1);
    const text = out.join("\n");
    expect(text).toContain("Error");
    expect(text).toContain("23505");
    expect(text).not.toContain("token-123");
    expect(text).not.toContain("hash-abc");
    expect(text).not.toContain(SECRET_PASSWORD);
  });

  it("[AUTH-012] describeError keeps expected refusals readable and hides everything else", () => {
    expect(describeError(new Error("x params: secret"))).not.toContain("secret");
    const wrapped = Object.assign(new Error("Failed query: ... params: secret"), {
      cause: Object.assign(new Error("duplicate"), { code: "23505" }),
    });
    expect(describeError(wrapped)).toContain("23505");
    expect(describeError("not an error")).toMatch(/unexpected/i);
  });
});
