export const CORS_MAX_AGE_SECONDS = 3600;

/**
 * The CORS policy for the bucket (MED-005), derived from the site origin. A bare array, the shape the R2 dashboard
 * "CORS policy" JSON box accepts (Cloudflare docs: R2 > Buckets > CORS), so it can be pasted as is.
 */
export function buildCorsRule(siteUrl: string) {
  const origin = new URL(siteUrl).origin;
  return [
    {
      AllowedOrigins: [origin],
      AllowedMethods: ["PUT"],
      AllowedHeaders: ["Content-Type"],
      ExposeHeaders: ["ETag"],
      MaxAgeSeconds: CORS_MAX_AGE_SECONDS,
    },
  ];
}
