import { z } from "zod";

/** The site time zone while none is stored (OD-189). */
export const DEFAULT_TIME_ZONE = "UTC";

/** Longest IANA name accepted (the longest real one is about 30 characters). */
const MAX_TIME_ZONE_LENGTH = 64;

/**
 * The canonical IANA name of a time zone (`europe/berlin` gives `Europe/Berlin`, `utc` gives `UTC`), or null when
 * the runtime does not know it (OD-189: validated with `Intl.DateTimeFormat`).
 */
export function canonicalTimeZone(zone: string): string | null {
  const value = zone.trim();
  if (value === "" || value.length > MAX_TIME_ZONE_LENGTH || !/^[A-Za-z0-9_+\-/]+$/.test(value)) {
    return null;
  }
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

/** A known IANA time zone, answered in its canonical spelling. */
export const timeZoneSchema = z
  .string()
  .max(MAX_TIME_ZONE_LENGTH, "Unknown time zone")
  .transform((value, ctx) => {
    const zone = canonicalTimeZone(value);
    if (zone === null) {
      ctx.addIssue({ code: "custom", message: "Unknown time zone" });
      return z.NEVER;
    }
    return zone;
  });
