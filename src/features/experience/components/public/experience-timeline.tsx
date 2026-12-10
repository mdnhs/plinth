import { OrgLogo } from "@/shared/ui/org-logo";
import { RichTextContent } from "@/shared/ui/rich-text-content";
import { isEmptyRichText } from "@/shared/lib/rich-text/normalize";
import type { PublicExperience } from "../../schemas/experience";
import { splitTags, type TimelineRole } from "../../lib/public-view";
import { DrawLine, PopIn } from "@/shared/ui/motion-in";
import { ExperienceItem } from "./experience-item";

export type TimelineEntry = TimelineRole<PublicExperience>;

/**
 * The experience timeline (EXP-061, EXP-062, EXP-086): Figma `Timeline` (`2019:1887`, 390 `65:1637`), pt 32, one
 * `Item` per role (gap 16): the 40px `Rail` and the `Content` column (gap 10, pb 28 except after the last role).
 * - Rail: the company logo and a 1.5px `border` line down to the next item (Figma centres it on x 19.25..20.75, which
 *   renders as two 75% pixels: drawn as a 2px line at 75% `border`, as Chrome snaps a 1.5px box to whole pixels); a role right below a role at the same
 *   company shows a 24px line and the 11px hollow `Role dot` instead of the logo (OD-96). No line after the last role.
 * - Content: the Experience Card island (first card open, OD-112) and the skill tags: four `Badge`s (12px Label/XSmall,
 *   padding 4/10, radius full, 1px `border`, `background`) then a `More` pill "+N" (`muted`, no border).
 * A list of articles; the role is each card's heading.
 */
export function ExperienceTimeline({
  roles,
  headingLevel = 3,
}: {
  roles: TimelineEntry[];
  /** 2 on `/experience` (h1 then the roles), 3 under the home section's h2. */
  headingLevel?: 2 | 3;
}) {
  return (
    <ol data-slot="experience-timeline" className="flex w-full flex-col pt-space-8">
      {roles.map((role, index) => {
        const last = index === roles.length - 1;
        const tags = splitTags(role.skills);
        return (
          <li
            key={role.id}
            data-slot="experience-item"
            className="flex w-full items-start gap-space-4"
          >
            <div
              data-slot="experience-rail"
              aria-hidden="true"
              className="flex w-10 shrink-0 flex-col items-center self-stretch"
            >
              {role.rail === "logo" ? (
                <PopIn>
                  <OrgLogo
                    name={role.company}
                    logoUrl={role.logo?.url ?? null}
                    size={40}
                    slot="experience-logo"
                  />
                </PopIn>
              ) : (
                <>
                  <span className="h-6 w-0.5 shrink-0 bg-border/75" />
                  {/* Figma `Role dot`: an 11px circle, r 4.75, 1.5 `muted-foreground` stroke on `background`. */}
                  <svg
                    data-slot="experience-role-dot"
                    width="11"
                    height="11"
                    viewBox="0 0 11 11"
                    className="block shrink-0"
                  >
                    <circle
                      cx="5.5"
                      cy="5.5"
                      r="4.75"
                      strokeWidth="1.5"
                      className="fill-background stroke-muted-foreground"
                    />
                  </svg>
                </>
              )}
              {last ? null : (
                <DrawLine data-slot="experience-line" className="min-h-px w-0.5 flex-1 bg-border/75" />
              )}
            </div>
            <article
              data-slot="experience-content"
              className={`flex min-w-0 flex-1 flex-col gap-space-2-5 ${last ? "" : "pb-space-7"}`}
            >
              <ExperienceItem
                role={role.role}
                company={role.company}
                period={role.periodLine}
                summary={role.summary}
                detailsHref={role.detailsHref}
                defaultOpen={index === 0}
                headingLevel={headingLevel}
              >
                {isEmptyRichText(role.details) ? null : (
                  <RichTextContent
                    doc={role.details}
                    variant="timeline"
                    mediaBaseUrl={role.mediaBaseUrl}
                  />
                )}
              </ExperienceItem>
              {role.skills.length > 0 ? (
                <ul
                  data-slot="experience-tags"
                  aria-label="Skills"
                  className="flex w-full flex-wrap content-start items-start gap-space-1-5"
                >
                  {tags.shown.map((skill) => (
                    <li
                      key={skill}
                      data-slot="experience-tag"
                      className="flex rounded-full border border-border bg-background px-[10px] py-space-1 text-label-xsmall leading-4 text-foreground"
                    >
                      {skill}
                    </li>
                  ))}
                  {tags.hidden.length > 0 ? (
                    <li
                      data-slot="experience-tag-more"
                      className="flex rounded-full bg-muted px-[10px] py-space-1 text-label-xsmall leading-4 text-muted-foreground"
                    >
                      <span aria-hidden="true">+{tags.hidden.length}</span>
                      {/* OD-112: the hidden tags stay readable by screen readers. */}
                      <span className="sr-only">{tags.hidden.join(", ")}</span>
                    </li>
                  ) : null}
                </ul>
              ) : null}
            </article>
          </li>
        );
      })}
    </ol>
  );
}
