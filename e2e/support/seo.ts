import { expect, type APIRequestContext } from "@playwright/test";
import { prodOrigin } from "./servers";

/**
 * URL of the default Open Graph image as the production home page links it. The route lives in the (site) group,
 * so Next serves it at /opengraph-image-<hash>; specs follow the link instead of hard-coding the suffix.
 */
export async function homeOgImageUrl(request: APIRequestContext): Promise<string> {
  const html = await (await request.get(`${prodOrigin}/`)).text();
  const url = html.match(/<meta property="og:image" content="([^"]+)"\/>/)?.[1];
  expect(url, "home page links an og:image").toBeDefined();
  return url!.replaceAll("&amp;", "&");
}
