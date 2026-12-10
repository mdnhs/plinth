/** The section total as drawn in `34:618`: ungrouped digits ("1045", OD-267). */
export function formatTotal(total: number): string {
  return String(total);
}

/** The card footer (GHB-061): "1045 contributions in the last year", singular at exactly 1. */
export function contributionsLine(total: number): string {
  return `${formatTotal(total)} ${total === 1 ? "contribution" : "contributions"} in the last year`;
}

const statFormat = new Intl.NumberFormat("en-US");

/** The hero stat value as drawn in `123:7338`: grouped en-US ("1,045", GHB-080, OD-267). */
export function formatStatValue(total: number): string {
  return statFormat.format(total);
}
