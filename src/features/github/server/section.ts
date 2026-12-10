import "server-only";
import { unstable_rethrow } from "next/navigation";
import { getGithubHome, type GithubHomeView } from "./home";

/**
 * The home page's read of the GitHub section (GHB-003, GHB-060): the cached `getGithubHome()`, where a rejected read
 * (a database error is never cached) renders the section as absent for this request only. Next's control-flow
 * rejections (a prerender abort carries a `digest`, ADM-016) are rethrown for React to handle, as the other slices'
 * providers do. Never calls GitHub.
 */
export async function getGithubSectionView(
  read: () => Promise<GithubHomeView> = getGithubHome,
): Promise<GithubHomeView> {
  try {
    return await read();
  } catch (error) {
    unstable_rethrow(error);
    console.error("github section read failed, treated as absent");
    return { state: "absent" };
  }
}
