/**
 * The key a tag is compared by (BLG-009, BLG-065): case, Unicode normal form and outer spaces do not count. Pure and
 * dependency-free, so the `/blog` island can use it without the Zod schemas (BLG-088).
 */
export const tagKey = (tag: string): string => tag.trim().normalize("NFC").toLowerCase();
