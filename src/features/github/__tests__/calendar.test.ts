import { afterEach, describe, expect, it } from "vitest";
import {
  CalendarShapeError,
  levelFor,
  monthLabels,
  normaliseCalendar,
  weekdayOf,
} from "../lib/calendar";
import {
  FIGMA_FIRST_DATE,
  FIGMA_LAST_DATE,
  FIGMA_LEVEL_COLUMNS,
  FIGMA_LOGIN,
  FIGMA_MONTH_LABELS,
  FIGMA_TOTAL,
  calendarResponse,
  figmaDays,
  figmaResponse,
  uniformDays,
} from "./support/figma-calendar";

/** Deep copy of the Figma response with `edit` applied to its `contributionCalendar`. */
// Rejection cases write any shape into the raw answer, so the edit callback is deliberately untyped.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function editedCalendar(edit: (calendar: any) => void): unknown {
  const json = structuredClone(figmaResponse()) as {
    data: { user: { contributionsCollection: { contributionCalendar: unknown } } };
  };
  edit(json.data.user.contributionsCollection.contributionCalendar);
  return json;
}

const originalTz = process.env.TZ;
afterEach(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

describe("normaliseCalendar", () => {
  it("[GHB-002] normalises the Figma fixture: 366 days in 53 columns, total 1045, levels equal the layer names", () => {
    const calendar = normaliseCalendar(figmaResponse(), FIGMA_LOGIN);
    expect(calendar.username).toBe(FIGMA_LOGIN);
    expect(calendar.total).toBe(FIGMA_TOTAL);
    expect(calendar.weeks).toHaveLength(53);
    const days = calendar.weeks.flatMap((week) => week.days);
    expect(days).toHaveLength(366);
    expect(days[0]!.date).toBe(FIGMA_FIRST_DATE);
    expect(days.at(-1)!.date).toBe(FIGMA_LAST_DATE);
    expect(calendar.weeks.map((week) => week.days.map((day) => day.level).join(""))).toEqual([
      ...FIGMA_LEVEL_COLUMNS,
    ]);
    expect(days.map((day) => day.count)).toEqual(figmaDays().map((day) => day.count));
  });

  it("[GHB-002] the total is totalContributions as returned, not the sum of the days", () => {
    const json = editedCalendar((calendar) => {
      calendar.totalContributions = 7;
    });
    expect(normaliseCalendar(json, FIGMA_LOGIN).total).toBe(7);
  });

  it("[GHB-002] 54 returned weeks are trimmed to the last 53", () => {
    // 2025-11-16 is a Sunday: 373 days make 53 full weeks plus a 2-day week.
    const json = calendarResponse(uniformDays("2025-11-16", 373, 2), 746);
    const calendar = normaliseCalendar(json, FIGMA_LOGIN);
    expect(calendar.weeks).toHaveLength(53);
    expect(calendar.weeks[0]!.days[0]!.date).toBe("2025-11-23");
    expect(calendar.weeks.at(-1)!.days.map((day) => day.date)).toEqual([
      "2026-11-22",
      "2026-11-23",
    ]);
  });

  it("[GHB-002] the level comes from the Figma buckets, never from GitHub's contributionLevel", () => {
    const json = editedCalendar((calendar) => {
      for (const week of calendar.weeks)
        for (const day of week.contributionDays) day.contributionLevel = "FOURTH_QUARTILE";
    });
    const levels = normaliseCalendar(json, FIGMA_LOGIN).weeks.map((week) =>
      week.days.map((day) => day.level).join(""),
    );
    expect(levels).toEqual([...FIGMA_LEVEL_COLUMNS]);
  });

  const rejections: [string, unknown][] = [
    ["a body without data", { errors: [] }],
    ["a null body", null],
    ["a user without contributionsCollection", { data: { user: { login: "a" } } }],
    [
      "a string count",
      editedCalendar((c) => (c.weeks[3].contributionDays[2].contributionCount = "4")),
    ],
    [
      "a missing count",
      editedCalendar((c) => delete c.weeks[3].contributionDays[2].contributionCount),
    ],
    ["a missing total", editedCalendar((c) => delete c.totalContributions)],
    ["weeks that are not a list", editedCalendar((c) => (c.weeks = {}))],
    ["no weeks at all", editedCalendar((c) => (c.weeks = []))],
    ["an empty week", editedCalendar((c) => (c.weeks[5].contributionDays = []))],
    [
      "a malformed date",
      editedCalendar((c) => (c.weeks[3].contributionDays[2].date = "2026/01/01")),
    ],
    [
      "an impossible date",
      editedCalendar((c) => (c.weeks[13].contributionDays[6].date = "2026-02-30")),
    ],
    [
      "a date with a time",
      editedCalendar((c) => (c.weeks[3].contributionDays[2].date = "2025-12-16T00:00:00Z")),
    ],
    [
      "a week with eight days",
      editedCalendar((c) =>
        c.weeks[4].contributionDays.push({ date: "2026-01-04", contributionCount: 0 }),
      ),
    ],
    ["days out of order", editedCalendar((c) => c.weeks[4].contributionDays.reverse())],
    ["a gap between weeks", editedCalendar((c) => c.weeks.splice(10, 1))],
    ["a partial week in the middle", editedCalendar((c) => c.weeks[10].contributionDays.pop())],
  ];
  for (const [name, json] of rejections) {
    it(`[GHB-002] rejects ${name}`, () => {
      expect(() => normaliseCalendar(json, FIGMA_LOGIN)).toThrow(CalendarShapeError);
    });
  }
});

describe("time zones and week layout", () => {
  it("[GHB-014] the same calendar, weekdays and month labels under Asia/Dhaka, America/Los_Angeles and UTC", () => {
    const outputs = ["Asia/Dhaka", "America/Los_Angeles", "UTC"].map((tz) => {
      process.env.TZ = tz;
      const calendar = normaliseCalendar(figmaResponse(), FIGMA_LOGIN);
      return JSON.stringify({
        calendar,
        weekdays: calendar.weeks.flatMap((w) => w.days.map((d) => weekdayOf(d.date))),
        labels: monthLabels(calendar.weeks),
      });
    });
    expect(outputs[1]).toBe(outputs[0]);
    expect(outputs[2]).toBe(outputs[0]);
  });

  it("[GHB-014] weekdays come from the date string: Sunday is 0, across DST changes and leap days", () => {
    process.env.TZ = "America/Los_Angeles";
    expect(weekdayOf("2025-11-23")).toBe(0);
    expect(weekdayOf("2026-03-08")).toBe(0);
    expect(weekdayOf("2026-11-01")).toBe(0);
    expect(weekdayOf("2024-02-29")).toBe(4);
    process.env.TZ = "Asia/Dhaka";
    expect(weekdayOf("2025-11-29")).toBe(6);
    expect(weekdayOf("2026-01-01")).toBe(4);
  });

  it("[GHB-014] every column is Sunday first, and partial first and last weeks keep only their own days", () => {
    // 2025-11-26 is a Wednesday; 363 days end on Monday 2026-11-23.
    const json = calendarResponse(uniformDays("2025-11-26", 363, 1), 363);
    const calendar = normaliseCalendar(json, FIGMA_LOGIN);
    const first = calendar.weeks[0]!.days;
    expect(first.map((day) => weekdayOf(day.date))).toEqual([3, 4, 5, 6]);
    const last = calendar.weeks.at(-1)!.days;
    expect(last.map((day) => weekdayOf(day.date))).toEqual([0, 1]);
    for (const week of calendar.weeks.slice(1, -1)) {
      expect(week.days.map((day) => weekdayOf(day.date))).toEqual([0, 1, 2, 3, 4, 5, 6]);
    }
  });

  it("[GHB-014] the Figma columns start on Sunday", () => {
    const calendar = normaliseCalendar(figmaResponse(), FIGMA_LOGIN);
    for (const week of calendar.weeks) expect(weekdayOf(week.days[0]!.date)).toBe(0);
  });
});

describe("month labels", () => {
  it("[GHB-062] the Figma fixture gives the drawn labels and columns of 34:239..34:250", () => {
    const calendar = normaliseCalendar(figmaResponse(), FIGMA_LOGIN);
    expect(monthLabels(calendar.weeks)).toEqual(
      FIGMA_MONTH_LABELS.map(({ label, x }) => ({ label, column: x / 15 })),
    );
  });

  it("[GHB-062] a label is dropped when it would sit within 2 columns of the previous one", () => {
    // A partial first week of Saturday 2026-02-28 only: no Feb label (its first Sunday is not shown), "Mar" on
    // column 1 (Sunday 2026-03-01), "Apr" on column 6 (Sunday 2026-04-05).
    const calendar = normaliseCalendar(
      calendarResponse(uniformDays("2026-02-28", 40, 0), 0),
      FIGMA_LOGIN,
    );
    expect(monthLabels(calendar.weeks)).toEqual([
      { label: "Mar", column: 1 },
      { label: "Apr", column: 6 },
    ]);
    expect(
      monthLabels([
        { days: [{ date: "2026-02-01", count: 0, level: 0 }] },
        { days: [{ date: "2026-03-01", count: 0, level: 0 }] },
        { days: [{ date: "2026-03-08", count: 0, level: 0 }] },
        { days: [{ date: "2026-04-05", count: 0, level: 0 }] },
      ]),
    ).toEqual([
      { label: "Feb", column: 0 },
      { label: "Apr", column: 3 },
    ]);
  });
});

describe("very large counts", () => {
  it("[GHB-015] a day with 5,000 contributions is level 4 and a total of 1,234,567 is accepted", () => {
    expect(levelFor(5_000)).toBe(4);
    const json = editedCalendar((calendar) => {
      calendar.weeks[52].contributionDays[1].contributionCount = 5_000;
      calendar.totalContributions = 1_234_567;
    });
    const calendar = normaliseCalendar(json, FIGMA_LOGIN);
    expect(calendar.total).toBe(1_234_567);
    expect(calendar.weeks[52]!.days[1]).toEqual({ date: "2026-11-23", count: 5_000, level: 4 });
  });

  it("[GHB-015] the buckets are 0, 1-3, 4-6, 7-9 and 10+", () => {
    expect([0, 1, 3, 4, 6, 7, 9, 10, 11, 999].map(levelFor)).toEqual([
      0, 1, 1, 2, 2, 3, 3, 4, 4, 4,
    ]);
  });

  const unsafe: [string, number][] = [
    ["above MAX_SAFE_INTEGER", Number.MAX_SAFE_INTEGER + 2],
    ["negative", -1],
    ["fractional", 1.5],
    ["NaN-like infinity", Number.POSITIVE_INFINITY],
  ];
  for (const [name, value] of unsafe) {
    it(`[GHB-015] a ${name} day count is refused`, () => {
      const json = editedCalendar(
        (c) => (c.weeks[0].contributionDays[0].contributionCount = value),
      );
      expect(() => normaliseCalendar(json, FIGMA_LOGIN)).toThrow(CalendarShapeError);
    });
    it(`[GHB-015] a ${name} total is refused`, () => {
      const json = editedCalendar((c) => (c.totalContributions = value));
      expect(() => normaliseCalendar(json, FIGMA_LOGIN)).toThrow(CalendarShapeError);
    });
  }
});
