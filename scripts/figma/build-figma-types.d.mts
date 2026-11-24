export type TextStyleValue = {
  family: string;
  size: number;
  /** "normal", a px string such as "32px", or a unitless ratio of the font size. */
  lineHeight: "normal" | `${number}px` | number;
  weight: number;
  letterSpacing: number;
};

export type FigmaSource = {
  tokens: Record<string, { light: string; dark: string | null }>;
  accent: Record<string, Record<string, string>>;
  /** Tokens that follow the accent ramp: [Light step, Dark step]. */
  accentFollow: Record<string, [number, number]>;
  textStyles: Record<string, TextStyleValue>;
  /** Computed-style form, e.g. "rgba(0, 0, 0, 0.08) 0px 1px 2px 0px". */
  shadows: Record<string, string>;
};

export function parseTextStyles(css: string): Record<string, TextStyleValue>;
export function parseShadows(css: string): Record<string, string>;
export function loadFigmaSource(root: string): FigmaSource;
export function renderFigmaTypes(source: FigmaSource): string;
