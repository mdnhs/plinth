import { z } from "zod";

/** A non-negative safe integer: GitHub counts and totals (GHB-015). Anything else is `bad_response`. */
export const contributionCount = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);

/** A real calendar date written `YYYY-MM-DD`, checked on the string with UTC arithmetic only (GHB-014). */
export const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const [y, m, d] = value.split("-").map(Number) as [number, number, number];
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  });

/**
 * The part of the GraphQL answer the calendar needs (GHB-002). Unknown fields such as GitHub's own
 * `contributionLevel` are ignored: the level comes from the Figma buckets.
 */
export const contributionsResponseSchema = z.object({
  data: z.object({
    user: z.object({
      contributionsCollection: z.object({
        contributionCalendar: z.object({
          totalContributions: contributionCount,
          weeks: z
            .array(
              z.object({
                contributionDays: z
                  .array(z.object({ date: calendarDate, contributionCount }))
                  .min(1)
                  .max(7),
              }),
            )
            .min(1),
        }),
      }),
    }),
  }),
});

export const heatLevel = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);

/** The normalised calendar as stored in `github_snapshot.calendar` and read back by the public view. */
export const githubCalendarSchema = z.strictObject({
  username: z.string().min(1),
  total: contributionCount,
  weeks: z
    .array(
      z.strictObject({
        days: z
          .array(z.strictObject({ date: calendarDate, count: contributionCount, level: heatLevel }))
          .min(1)
          .max(7),
      }),
    )
    .min(1)
    .max(53),
});

export type GithubCalendar = z.infer<typeof githubCalendarSchema>;
export type GithubWeek = GithubCalendar["weeks"][number];
export type GithubDay = GithubWeek["days"][number];
export type HeatLevel = GithubDay["level"];
