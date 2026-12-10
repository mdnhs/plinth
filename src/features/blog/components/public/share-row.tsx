import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { CopyLinkButton } from "./copy-link-button";

/** The LinkedIn share URL of a post (BLG-069). */
export const linkedInShareUrl = (url: string): string =>
  `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;

/**
 * The share row (`63:859` / `2019:3183`, BLG-069): pt 8, gap 8; "Copy link" (outline, the client island) and "Share on
 * LinkedIn" (ghost link, new tab, `noopener noreferrer`, the new-tab hint as its description), both with the 16px
 * arrow as drawn. `disabled` renders both as inert buttons (the admin preview, BLG-044).
 */
export function ShareRow({ url, disabled = false }: { url: string; disabled?: boolean }) {
  return (
    <div data-slot="share-row" className="flex flex-wrap items-start gap-space-2 pt-space-2">
      {disabled ? (
        <>
          <Button
            variant="outline"
            trailingIcon="arrow-right-02"
            disabled
            data-slot="share-copy"
            className="w-[114px]"
          >
            Copy link
          </Button>
          <Button variant="ghost" trailingIcon="arrow-right-02" disabled data-slot="share-linkedin">
            Share on LinkedIn
          </Button>
        </>
      ) : (
        <>
          <CopyLinkButton url={url} />
          <Button asChild variant="ghost">
            <a
              href={linkedInShareUrl(url)}
              target="_blank"
              rel="noopener noreferrer"
              data-slot="share-linkedin"
              aria-describedby="share-new-tab"
            >
              <span>Share on LinkedIn</span>
              <Icon name="arrow-right-02" size={16} />
            </a>
          </Button>
          <span id="share-new-tab" hidden>
            Opens in a new tab
          </span>
        </>
      )}
    </div>
  );
}
