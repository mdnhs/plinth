import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("vercel.json", () => {
  it("[GHB-034] declares exactly one daily cron, on the GitHub refresh route", () => {
    const config = JSON.parse(readFileSync(join(process.cwd(), "vercel.json"), "utf8")) as {
      crons?: { path: string; schedule: string }[];
    };
    expect(config.crons).toEqual([{ path: "/api/cron/github-refresh", schedule: "0 5 * * *" }]);
    // Five fields, a fixed minute and hour, every day: once a day.
    const [minute, hour, ...rest] = config.crons![0]!.schedule.split(" ");
    expect(minute).toMatch(/^\d+$/);
    expect(hour).toMatch(/^\d+$/);
    expect(rest).toEqual(["*", "*", "*"]);
    // The route takes no input: no query string in the cron path.
    expect(config.crons![0]!.path).not.toContain("?");
  });
});
