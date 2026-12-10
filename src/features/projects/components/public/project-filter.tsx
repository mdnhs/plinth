// client: the active category chip lives in the ?category= URL state (nuqs) and filters the prerendered list.
"use client";

import { parseAsString, useQueryState } from "nuqs";
import type { ProjectCardData } from "../../lib/card";
import type { ProjectCategory } from "../../lib/visibility";
import { ProjectGrid } from "./project-grid";

const CATEGORY = "category";
// Shallow (no server round trip) and replace: browsing the chips adds no history entries (PRJ-065).
const urlOptions = { history: "replace", shallow: true } as const;

/** The active category slug: the URL value when it names a chip, else null ("All", PRJ-065). */
function useActiveCategory(categories: readonly ProjectCategory[]) {
  const [value, setValue] = useQueryState(CATEGORY, parseAsString);
  const active = categories.some((c) => c.slug === value) ? value : null;
  return [active, (slug: string | null) => void setValue(slug, urlOptions)] as const;
}

function chipClass(pressed: boolean) {
  return (
    "flex cursor-pointer items-start rounded-full px-space-3 py-space-1-5 text-label-xsmall leading-4 whitespace-nowrap transition-[background-color,border-color,color,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] outline-none focus-visible:ring-focus " +
    // `2019:2928`: the active chip is `primary` without a border (38x28); the others have the 1px `border` (x30).
    (pressed
      ? "bg-primary text-primary-foreground"
      : "border border-border bg-background text-foreground hover:bg-accent")
  );
}

export type ProjectFilterViewProps = {
  categories: ProjectCategory[];
  active: string | null;
  onSelect?: (slug: string | null) => void;
};

/**
 * The `/projects` filter chips (`2019:2927`, 390 `68:1087`): "All" plus one chip per category, a labelled group of
 * toggle buttons (`aria-pressed`, PRJ-086), Label/XSmall, padding 6/12, gap 6 with wrapping, 6px above.
 */
export function ProjectFilterView({ categories, active, onSelect }: ProjectFilterViewProps) {
  const chips = [{ label: "All", slug: null as string | null }, ...categories];
  return (
    <div
      role="group"
      aria-label="Filter projects by category"
      data-slot="project-filter"
      className="flex flex-wrap content-start items-start gap-space-1-5 pt-space-1-5"
    >
      {chips.map((chip) => {
        const pressed = chip.slug === active;
        return (
          <button
            key={chip.slug ?? "all"}
            type="button"
            data-slot="project-filter-chip"
            aria-pressed={pressed}
            onClick={() => onSelect?.(chip.slug)}
            className={chipClass(pressed)}
          >
            {chip.label}
          </button>
        );
      })}
    </div>
  );
}

/** The chips bound to `?category=` (PRJ-065): a direct load applies it, an unknown value shows All. */
export function ProjectFilter({ categories }: { categories: ProjectCategory[] }) {
  const [active, select] = useActiveCategory(categories);
  return <ProjectFilterView categories={categories} active={active} onSelect={select} />;
}

export type ProjectListGridProps = {
  projects: ProjectCardData[];
  categories: ProjectCategory[];
  /** Ignore the URL (the static fallback rendered before the URL is read). */
  unfiltered?: boolean;
};

function ListGrid({ projects, active }: { projects: ProjectCardData[]; active: string | null }) {
  const shown = active ? projects.filter((p) => p.category === active) : projects;
  return (
    <div className="flex w-full flex-col gap-space-3-5">
      <ProjectGrid projects={shown} headingLevel={2} label="Projects" />
      <p
        data-slot="projects-count"
        aria-live="polite"
        className="text-mono-small text-muted-foreground"
      >
        Showing {shown.length} {shown.length === 1 ? "project" : "projects"}
      </p>
    </div>
  );
}

function FilteredListGrid({ projects, categories }: Omit<ProjectListGridProps, "unfiltered">) {
  const [active] = useActiveCategory(categories);
  return <ListGrid projects={projects} active={active} />;
}

/**
 * The `/projects` grid and its footnote "Showing N projects" (`2019:2945`, Mono/Small, 14 below the grid), filtered
 * in the browser by the active chip over the prerendered list, so the page stays static (PRJ-064, PRJ-065).
 */
export function ProjectListGrid({
  projects,
  categories,
  unfiltered = false,
}: ProjectListGridProps) {
  return unfiltered ? (
    <ListGrid projects={projects} active={null} />
  ) : (
    <FilteredListGrid projects={projects} categories={categories} />
  );
}
