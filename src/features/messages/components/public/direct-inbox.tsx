import { Icon } from "@/shared/ui/icon/icon";
import type { LetsTalkContent } from "../../schemas/contact-settings";
import { CopyEmailButton } from "./copy-email-button";

/**
 * Direct inbox (MSG-071, Figma `36:236`, gap 10): the eyebrow "DIRECT INBOX" (Mono/Eyebrow `muted-foreground`), the
 * Email row (the address in Display/Email: 58 desktop, 44 tablet, 26 mobile; wraps after "@" and never overflows,
 * OD-258; Copy at the right), and Availability (`125:1297`, gap 16; stacked with gap 10 at 390): the reply-time pill
 * (`success-subtle`, radius full, padding 6/12/6/10, an 8px `success` dot with a 3px halo, Label/Small
 * `success-foreground`) and Book a call (calendar-03 16, the underlined label, arrow-up-right-01 14; a new tab).
 */
export function DirectInbox({
  content,
  availability,
  emailId,
}: {
  content: LetsTalkContent & { email: string };
  availability: boolean;
  emailId: string;
}) {
  const [local, domain] = splitEmail(content.email);
  return (
    <div data-slot="lets-talk-inbox" className="flex w-full flex-col gap-space-4 md:gap-space-2-5">
      <p className="text-mono-eyebrow text-muted-foreground uppercase">Direct inbox</p>
      <div
        data-slot="lets-talk-email-row"
        className="flex w-full items-center justify-between gap-space-2"
      >
        <a
          id={emailId}
          href={`mailto:${content.email}`}
          data-slot="lets-talk-email"
          className="min-w-0 text-display-email-mobile text-foreground [overflow-wrap:anywhere] outline-none focus-visible:ring-focus md:text-display-email-tablet lg:text-display-email-desktop"
        >
          {local}
          {/* A long address breaks after "@" first (OD-258). */}
          <wbr />@{domain}
        </a>
        <CopyEmailButton email={content.email} targetId={emailId} />
      </div>
      {availability ? (
        <div
          data-slot="lets-talk-availability"
          className="flex flex-col items-start gap-space-2-5 md:flex-row md:items-center md:gap-space-4"
        >
          {content.replyTimeLabel ? (
            <p
              data-slot="lets-talk-reply-time"
              className="inline-flex items-center gap-space-2 rounded-full bg-success-subtle py-[6px] pr-space-3 pl-space-2-5 text-label-small leading-[18px] text-success-foreground"
            >
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full bg-success shadow-[0_0_0_3px_color-mix(in_srgb,var(--success)_30%,transparent)]"
              />
              {content.replyTimeLabel}
            </p>
          ) : null}
          {content.bookCall ? (
            <a
              href={content.bookCall.url}
              target="_blank"
              rel="noopener noreferrer"
              data-slot="lets-talk-book-call"
              className="inline-flex items-center gap-[6px] rounded-xs text-label-small leading-[18px] text-foreground outline-none focus-visible:ring-focus"
            >
              <Icon name="calendar-03" size={16} />
              <span className="underline underline-offset-2">{content.bookCall.label}</span>
              <Icon name="arrow-up-right-01" size={14} />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function splitEmail(email: string): [string, string] {
  const at = email.lastIndexOf("@");
  return at < 0 ? [email, ""] : [email.slice(0, at), email.slice(at + 1)];
}
