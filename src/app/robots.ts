import type { MetadataRoute } from "next";
import { buildRobots } from "@/features/seo";
import { getEnv } from "@/server/env";

/** /robots.txt (SEO-004). */
export default function robots(): MetadataRoute.Robots {
  return buildRobots(getEnv().NEXT_PUBLIC_SITE_URL);
}
