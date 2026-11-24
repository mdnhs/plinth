export interface FindUncoveredOptions {
  specRoot: string;
  testRoots: string[];
  testFileSuffixes?: string[];
}
export function findUncovered(
  options: FindUncoveredOptions,
): Promise<{ id: string; spec: string }[]>;
