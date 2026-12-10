import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import type { PublicProject } from "../../schemas/project";

/**
 * The Next project card of a detail page (PRJ-066, PRJ-068; `2019:3039`): 1px `border`, radius lg, padding 18/20,
 * "NEXT PROJECT" (Mono/Eyebrow), the name (Heading/H3) and its summary (Body/Small), and the ghost "Next →" button.
 */
export function NextProjectCard({ next }: { next: PublicProject }) {
  return (
    <nav
      data-slot="detail-next"
      aria-label="Next project"
      className="group/next flex w-full items-center justify-between gap-space-4 rounded-lg border border-border px-space-5 py-[18px] transition-[border-color,box-shadow,background-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-ring hover:bg-card hover:shadow-sm"
    >
      <div className="flex min-w-0 flex-col gap-space-1">
        <p className="text-mono-eyebrow text-muted-foreground">NEXT PROJECT</p>
        <p data-slot="detail-next-name" className="text-heading-h3 text-foreground">
          {next.name}
        </p>
        <p className="text-body-small text-muted-foreground">{next.summary}</p>
      </div>
      <Button asChild variant="ghost" className="shrink-0">
        <Link
          href={`/projects/${next.slug}`}
          prefetch={false}
          data-slot="detail-next-link"
          aria-label={`Next project: ${next.name}`}
        >
          <span>Next</span>
          <Icon
            name="arrow-right-02"
            size={16}
            className="transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/next:translate-x-0.5"
          />
        </Link>
      </Button>
    </nav>
  );
}
