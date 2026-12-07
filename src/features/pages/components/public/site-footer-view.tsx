import { HatchRow, PageRow } from "@/shared/ui/page-row";
import type { FooterView } from "../../schemas/pages";
import { FooterBottom } from "./footer-bottom";
import { FooterMenu } from "./footer-menu";
import { FooterWordmark } from "./footer-wordmark";

/**
 * The site footer (PGS-060): the `Divider / Hatch` (`63:1085`), `Row / Footer` (`63:1088`: the wordmark and the
 * section menu in the 896 column, `background`, 1px `border` sides from `lg`, full width at 768 and 390) and
 * `Row / Footer bottom` (`63:1102`). The `contentinfo` landmark holds all three, so exactly one divider precedes the
 * footer rows wherever it renders (the `(site)` layout and the global 404 only).
 */
export function SiteFooterView({ view }: { view: FooterView }) {
  return (
    <footer data-slot="site-footer" className="relative w-full">
      <HatchRow slot="site-footer-divider" />
      <PageRow slot="site-footer" className="@container flex flex-col items-start">
        <FooterWordmark lines={view.wordmark} />
        {view.links.length > 0 ? <FooterMenu links={view.links} /> : null}
      </PageRow>
      <FooterBottom copyright={view.copyright} legal={view.legal} />
    </footer>
  );
}
