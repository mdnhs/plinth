export const viewports = {
  "desktop-1920": { width: 1920, height: 1080 },
  "desktop-1440": { width: 1440, height: 900 },
  "tablet-768": { width: 768, height: 1024 },
  "mobile-390": { width: 390, height: 844 },
} as const;

export type ViewportName = keyof typeof viewports;
