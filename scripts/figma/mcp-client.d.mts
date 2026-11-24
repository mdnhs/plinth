export const DEFAULT_TIMEOUT_MS: number;
export class FigmaTimeoutError extends Error {
  constructor(name: string, ms: number);
}
export type McpContent = { type: string; text?: string; data?: string; mimeType?: string };
export function stripPromo(text: string): string;
export function callFigmaToolContent(
  name: string,
  args?: Record<string, unknown>,
  options?: { url?: string; timeoutMs?: number },
): Promise<McpContent[]>;
export function callFigmaTool(
  name: string,
  args?: Record<string, unknown>,
  url?: string,
): Promise<string>;
export class FigmaRateLimitError extends Error {
  constructor(message: string);
}
export function rateLimitMessage(content: McpContent[]): string | null;
