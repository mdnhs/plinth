import { projectHost, safeHttpUrl } from "../../lib/format";
import type { PublicProject } from "../../schemas/project";

/** STACK on the detail page (OD-142): the first two items joined with " · ", then " +N" for the rest. */
export function stackSummary(stack: readonly string[]): string {
  const shown = stack.slice(0, 2).join(" · ");
  return stack.length > 2 ? `${shown} +${stack.length - 2}` : shown;
}

/**
 * The detail meta row (PRJ-066, `2019:2996`): 1px `border` above and below, padding 16/0; one column per value
 * (WEBSITE as a link to the live site, STACK, IMPACT), each a Mono/Eyebrow key over a Label/Default value (gap 6),
 * sharing the width from 768 and stacked with gap 12 at 390 (`65:4592`). A column with no value is left out.
 */
export function ProjectMeta({ project }: { project: PublicProject }) {
  const liveUrl = safeHttpUrl(project.liveUrl);
  const host = projectHost(liveUrl);
  const items = [
    host && liveUrl
      ? {
          key: "WEBSITE",
          value: (
            <a
              href={liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xs outline-none hover:underline focus-visible:ring-focus"
            >
              {host}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ),
        }
      : null,
    project.stack.length > 0 ? { key: "STACK", value: stackSummary(project.stack) } : null,
    project.impact ? { key: "IMPACT", value: project.impact } : null,
  ].filter((item) => item !== null);
  if (items.length === 0) return null;
  return (
    <dl
      data-slot="detail-meta"
      className="flex w-full flex-col gap-space-3 border-y border-border py-space-4 md:flex-row md:gap-0"
    >
      {items.map((item) => (
        <div
          key={item.key}
          data-slot="detail-meta-item"
          className="flex min-w-0 flex-1 flex-col-reverse items-start gap-space-1-5 whitespace-nowrap"
        >
          <dd className="text-label-default w-full truncate leading-5 text-foreground">
            {item.value}
          </dd>
          <dt className="text-mono-eyebrow text-muted-foreground">{item.key}</dt>
        </div>
      ))}
    </dl>
  );
}
