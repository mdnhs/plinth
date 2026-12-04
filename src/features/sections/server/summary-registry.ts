import type { SectionSummary, SectionType } from "../schemas/sections";

type SummaryProvider = () => Promise<SectionSummary | null>;

const providers = new Map<SectionType, SummaryProvider>();

/**
 * Registers an optional dynamic summary line for a section row (`SEC-012`), populated as each
 * content slice lands. Missing providers render no summary line in Phase 3 (OD-77).
 */
export function registerSectionSummary(type: SectionType, provider: SummaryProvider): void {
  providers.set(type, provider);
}

export async function readSectionSummaries(): Promise<Partial<Record<SectionType, SectionSummary>>> {
  const entries = await Promise.all(
    [...providers.entries()].map(async ([type, provider]) => {
      try {
        const value = await provider();
        return value ? ([type, value] as const) : null;
      } catch {
        return null;
      }
    }),
  );
  const out: Partial<Record<SectionType, SectionSummary>> = {};
  for (const entry of entries) {
    if (entry) out[entry[0]] = entry[1];
  }
  return out;
}

