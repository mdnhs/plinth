export type BaselineEntry = { name: string; nodeId: string; project: string };
export type McpContent = { type: string; text?: string; data?: string; mimeType?: string };
export function parseManifest(text: string): BaselineEntry[];
export function selectEntries(entries: BaselineEntry[], names: string[]): BaselineEntry[];
export function imageFromContent(content: McpContent[]): Buffer;
export function baselinePath(root: string, entry: BaselineEntry): string;
export function pngSize(png: Buffer): { width: number; height: number };
