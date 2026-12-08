import { NotFoundPage } from "../_root/not-found-page";

/**
 * `notFound()` inside a site page (PGS-070): the same 404 content as the global 404, inside the site layout (which
 * adds the footer). A real 404 status only where `notFound()` runs before the shell streams; the proxy decides the
 * Experience and Projects 404s first (rewrites to an unmatched path, answered by `src/app/global-not-found.tsx`).
 * Next adds `noindex` to 404 responses.
 */
export default function SiteNotFound() {
  return <NotFoundPage />;
}
