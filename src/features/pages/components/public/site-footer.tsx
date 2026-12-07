import { getFooter } from "../../server/service";
import { SiteFooterView } from "./site-footer-view";

/**
 * The footer of every public page (PGS-060..PGS-067), rendered once by the `(site)` layout and by the global 404.
 * One cached, tagged read (`getFooter`, PGS-002), so the pages keep their static shell.
 */
export async function SiteFooter() {
  const view = await getFooter();
  return <SiteFooterView view={view} />;
}
