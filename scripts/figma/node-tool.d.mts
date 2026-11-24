export function summarizeMetadata(xml: string): string[];
export function summarizeVariables(text: string): string[];
export function groupClasses(className: string): Record<string, string[]>;
export function summarizeDesignContext(code: string): string[];
export function formatSummary(input: {
  nodeId: string;
  metadata: string;
  variables: string | Error;
  design: string | Error;
}): string;
export function shouldWriteRaw(exists: boolean, sections: (string | Error)[]): boolean;
