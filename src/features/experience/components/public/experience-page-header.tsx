import { PageRow } from "./page-row";
import { RevealWords } from "@/shared/ui/reveal-words";

/**
 * `/experience` page header (EXP-063): Figma `Row / Experience header` 1440 `2019:2679`, 390 `69:1339`. Padding
 * 40/32/28 (40/20/28 at 390), gap 14: H1 "Experience" (Heading/H2 at 390), the intro (Body/Large
 * `foreground-secondary`, OD-104) and the Summary (pt 6, gap 24) of three stats: value Heading/H3 over a
 * Mono/Eyebrow label (gap 2). Full-width bottom rule.
 */
export function ExperiencePageHeader({
  title,
  intro,
  stats,
}: {
  title: string;
  intro?: string;
  stats: { roles: number; companies: number; since: string };
}) {
  const items = [
    { label: "ROLES", value: String(stats.roles) },
    { label: "COMPANIES", value: String(stats.companies) },
    { label: "SINCE", value: stats.since },
  ];
  return (
    <PageRow
      slot="experience-page-header"
      bordered
      className="flex flex-col items-start gap-space-3-5 px-space-5 pt-space-10 pb-space-7 md:px-space-8"
    >
      <h1
        data-slot="experience-page-title"
        className="text-heading-h2 whitespace-nowrap text-foreground md:text-heading-h1"
      >
        <RevealWords delay={0.1}>{title}</RevealWords>
      </h1>
      {intro ? (
        <p
          data-slot="experience-page-intro"
          className="text-body-large w-full text-foreground-secondary"
        >
          {intro}
        </p>
      ) : null}
      <dl data-slot="experience-stats" className="flex items-start gap-space-6 pt-space-1-5">
        {items.map((item) => (
          <div
            key={item.label}
            data-slot="experience-stat"
            className="flex flex-col-reverse items-start gap-space-0-5 whitespace-nowrap"
          >
            <dt className="text-mono-eyebrow text-muted-foreground">{item.label}</dt>
            <dd className="text-heading-h3 text-foreground">{item.value}</dd>
          </div>
        ))}
      </dl>
    </PageRow>
  );
}
