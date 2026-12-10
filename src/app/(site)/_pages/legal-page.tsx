import { notFound } from "next/navigation";
import {
  buildPageMetadata,
  getPublicPage,
  lastUpdatedLabel,
  PageBody,
  PageHeader,
  PageHeaderDivider,
} from "@/features/pages";
import { PageNavbar } from "./page-chrome";

export type LegalKey = "privacy" | "terms";

/** The head of a legal page (PGS-093): as About's (PGS-083), titles "Privacy Policy" / "Terms" by default. */
export async function legalMetadata(key: LegalKey) {
  return buildPageMetadata(key, await getPublicPage(key));
}

/**
 * `/privacy` and `/terms` (PGS-090): the navbar row, the page header ("← Home", "Last updated · <date>" from the last
 * content change, the title, the intro when set), a hatch divider and the body; the footer comes from the site layout.
 * Static: one tagged cached read (PGS-113). While the page is not public the proxy answers 404 first (PGS-072); the
 * `notFound()` here is the backstop.
 */
export async function LegalPage({ pageKey }: { pageKey: LegalKey }) {
  const page = await getPublicPage(pageKey);
  if (!page) notFound();
  return (
    <>
      <PageNavbar />
      <main>
        <PageHeader
          title={page.title}
          intro={page.intro}
          lastUpdated={page.contentUpdatedAt ? lastUpdatedLabel(page.contentUpdatedAt) : null}
        />
        <PageHeaderDivider />
        <PageBody doc={page.body} mediaBaseUrl={page.mediaBaseUrl} />
      </main>
    </>
  );
}
