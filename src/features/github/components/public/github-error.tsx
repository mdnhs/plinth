import { RetryButton } from "./retry-button";

/** One straight side of the dashed outline: 6px dashes 4px apart, whole dashes fitted to the side. */
const SIDE = "pointer-events-none absolute";
const H_DASHES =
  "bg-[linear-gradient(to_right,var(--border)_60%,transparent_60%)] bg-[length:10px_1px] [background-repeat:round_no-repeat]";
const V_DASHES =
  "bg-[linear-gradient(to_bottom,var(--border)_60%,transparent_60%)] bg-[length:1px_10px] [background-repeat:no-repeat_round]";

/** The 6px dash centred on a 14px corner's arc (the stroke centred 0.5 inside the border box). */
function CornerDash({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      data-slot="github-error-corner"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      className={`${SIDE} ${className}`}
    >
      <path
        d="M 0.5 14 A 13.5 13.5 0 0 1 14 0.5"
        fill="none"
        stroke="var(--border)"
        strokeWidth="1"
        strokeDasharray="0 7.6 6 20"
      />
    </svg>
  );
}

/**
 * The dashed outline of `56:754`. Chrome's `border-style: dashed` draws 3px dashes on a 1px border; Figma draws 6px
 * dashes about 4px apart, fitted to each side between the corners, plus one dash centred on each corner arc. The card
 * keeps a transparent 1px border for its drawn box, and this decorative layer paints the drawn dashes over it.
 */
function DashedOutline() {
  return (
    <span aria-hidden="true" data-slot="github-error-outline" className="contents">
      <span
        data-slot="github-error-dashes"
        className={`${SIDE} -top-px right-[6px] left-[10px] h-px ${H_DASHES}`}
      />
      <span className={`${SIDE} right-[6px] -bottom-px left-[10px] h-px ${H_DASHES}`} />
      <span className={`${SIDE} top-[10px] bottom-[6px] -left-px w-px ${V_DASHES}`} />
      <span className={`${SIDE} top-[10px] -right-px bottom-[6px] w-px ${V_DASHES}`} />
      <CornerDash className="-top-px -left-px" />
      <CornerDash className="-top-px -right-px rotate-90" />
      <CornerDash className="-right-px -bottom-px rotate-180" />
      <CornerDash className="-bottom-px -left-px -rotate-90" />
    </span>
  );
}

/**
 * The error frame `56:752` (card `56:754`): a dashed `border` card (radius-xl, `card`, padding 48/24, gap 12,
 * centred) with the title (Heading/H4 `foreground`), the body (Body/Small `foreground-secondary`) and the actions
 * (`56:757`, 6px top padding, gap 8): the outline Retry island and the "View on GitHub" link (`56:762`, padding 8/10,
 * Label/Small `muted-foreground`, at least the drawn 113 wide) to the profile built from the validated username, in
 * a new tab. The same drawn copy for every failure code, so no configuration detail reaches the public (GHB-066,
 * OD-270).
 */
export function GithubError({ profileUrl }: { profileUrl: string }) {
  return (
    <div
      data-slot="github-error"
      className="relative flex w-full flex-col items-center gap-space-3 rounded-xl border border-transparent bg-card px-space-6 py-space-12 text-center"
    >
      <DashedOutline />
      <h3 className="text-heading-h4 text-foreground">
        Couldn&apos;t load contributions right now
      </h3>
      <p className="text-body-small text-foreground-secondary">
        GitHub may be rate-limiting requests. Try again in a moment.
      </p>
      <div data-slot="github-error-actions" className="flex items-start gap-space-2 pt-space-1-5">
        <RetryButton />
        <a
          href={profileUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-slot="github-profile-link"
          className="flex min-w-[113px] items-center justify-center gap-space-1 px-space-2-5 py-space-2 text-label-small whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:focus-forced"
        >
          View on GitHub
        </a>
      </div>
    </div>
  );
}
