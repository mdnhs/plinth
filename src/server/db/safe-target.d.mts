export const MARKER_TABLE: string;
export function endpointHost(url: string): string;
export function assertNotProduction(input: {
  testUrl: string | undefined;
  productionUrls: ReadonlyArray<string | undefined>;
}): void;
export function markTestDatabase(
  testUrl: string,
  productionUrls: ReadonlyArray<string | undefined>,
): Promise<void>;
