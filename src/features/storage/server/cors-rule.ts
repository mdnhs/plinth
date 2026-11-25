export const CORS_MAX_AGE_SECONDS = 3600;

/** The CORS rule the bucket needs for browser PUT uploads (MED-005), derived from the site origin. */
export function buildCorsRule(siteUrl: string) {
  const origin = new URL(siteUrl).origin;
  return {
    CORSRules: [
      {
        AllowedOrigins: [origin],
        AllowedMethods: ["PUT"],
        AllowedHeaders: ["content-type"],
        MaxAgeSeconds: CORS_MAX_AGE_SECONDS,
      },
    ],
  };
}
