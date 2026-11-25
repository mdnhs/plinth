import { describe, expect, it, vi } from "vitest";
import {
  assertExplicitTarget,
  formatOwnerOutput,
  parseOwnerArgs,
  runOwnerCommand,
  type OwnerCliIo,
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

  it("[AUTH-011] both commands need an explicit database target", () => {
    expect(() => assertExplicitTarget([], {})).toThrow(/explicit target/i);
    expect(() => assertExplicitTarget(["--env-file=.env.local"], {})).not.toThrow();
    expect(() => assertExplicitTarget([], { OWNER_TARGET: "confirm" })).not.toThrow();
    expect(() => assertExplicitTarget([], { OWNER_TARGET: "yes" })).toThrow();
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
