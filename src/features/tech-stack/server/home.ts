import { cacheLife, cacheTag } from "next/cache";
import { cacheTags } from "@/server/cache";
import type { PublicTechStack } from "../schemas/tech-stack";
import { techStackPayload } from "./public-view";
import { getVisibleTechStack } from "./service";

/**
 * The home Tech Stack section data (TEC-060, TEC-022): the cached visible read (TEC-008) as the `GET /api/tech-stack`
 * payload, so the page and the API format alike. Cached and tagged like `getVisibleTechStack` (`tech-stack` and
 * `site-settings`): a write reaches `/` without a redeploy (TEC-065) and `/` stays prerendered.
 */
export async function getTechStackHome(): Promise<PublicTechStack> {
  "use cache";
  cacheTag(cacheTags.techStack, cacheTags.siteSettings);
  cacheLife("max");
  return techStackPayload(await getVisibleTechStack());
}
