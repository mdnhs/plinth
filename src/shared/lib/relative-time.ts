const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;

/**
 * "just now", "3 hours ago", "2 days ago", "3 weeks ago", "4 months ago", "1 year ago": the admin lists' Updated
 * column and the Overview activity rows (EXP-030, PRJ-030, PRJ-081).
 */
export function relativeTime(date: Date | string, now: Date): string {
  const seconds = Math.max(0, (now.getTime() - new Date(date).getTime()) / 1000);
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return "just now";
  if (minutes < 60) return plural(minutes, "minute");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return plural(hours, "hour");
  const days = Math.floor(hours / 24);
  if (days < 7) return plural(days, "day");
  if (days < 30) return plural(Math.floor(days / 7), "week");
  if (days < 365) return plural(Math.floor(days / 30), "month");
  return plural(Math.floor(days / 365), "year");
}
