export interface FindUncoveredOptions {
  specRoot: string;
  testRoots: string[];
  testFileSuffixes?: string[];
  includeInProgress?: boolean;
}
export function findUncovered(
  options: FindUncoveredOptions,
): Promise<{ id: string; spec: string }[]>;
