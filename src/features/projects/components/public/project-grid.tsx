// client: holds the hovered or focused card of the grid so the other cards dim (PRJ-063).
"use client";

import { useEffect, useRef, useState, type FocusEvent, type PointerEvent } from "react";
import { ProjectCard } from "@/shared/ui/project-card";
import type { ProjectCardData } from "../../lib/card";

export type ProjectGridProps = {
  projects: ProjectCardData[];
  /** Card title level: 3 under a section heading, 2 under the page H1. */
  headingLevel?: 2 | 3;
  /** Accessible name of the list. */
  label: string;
};

const HOVER_QUERY = "(hover: hover) and (pointer: fine)";

/**
 * The 2-column project grid (1 column below 768, gap 14; `2019:1974`, `65:1718`) with the hover/dim rule of
 * `32:226`: on a hover-capable pointer, hovering a card (or keyboard focus inside it) shows its Hover state and dims
 * every other card's media to 45%; leaving the grid restores all. Touch input never dims. Dimming is opacity only,
 * so no card leaves the accessibility tree. A list of articles with the name as heading (PRJ-086).
 */
export function ProjectGrid({ projects, headingLevel = 3, label }: ProjectGridProps) {
  // Mouse hover and keyboard focus are tracked apart, so leaving the grid with the mouse keeps a focused card
  // active and a blur elsewhere does not clear a hovered one; hover wins while both exist.
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const active = hovered ?? focused;
  const [canHover, setCanHover] = useState(false);
  // Focus that follows a pointer press (a tap on a link) is not keyboard focus: it never dims.
  const pressed = useRef(false);
  useEffect(() => {
    const query = window.matchMedia(HOVER_QUERY);
    const update = () => setCanHover(query.matches);
    update();
    query.addEventListener("change", update);
    const keyboard = () => {
      pressed.current = false;
    };
    document.addEventListener("keydown", keyboard, true);
    return () => {
      query.removeEventListener("change", update);
      document.removeEventListener("keydown", keyboard, true);
    };
  }, []);

  const enter = (index: number) => (event: PointerEvent) => {
    // A touch or pen contact never dims (PRJ-063); only a mouse on a hover-capable device does.
    if (event.pointerType !== "mouse" || !canHover) return;
    setHovered(index);
  };
  const focus = (index: number) => () => {
    if (!pressed.current) setFocused(index);
  };
  const blur = (index: number) => (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null))
      setFocused((current) => (current === index ? null : current));
  };

  return (
    <ul
      data-slot="project-grid"
      aria-label={label}
      onPointerLeave={() => setHovered(null)}
      onPointerDownCapture={() => {
        pressed.current = true;
      }}
      className="grid w-full grid-cols-1 gap-space-3-5 md:grid-cols-2"
    >
      {projects.map((project, index) => (
        <li
          key={project.slug}
          data-slot="project-grid-item"
          data-category={project.category}
          onPointerEnter={enter(index)}
          onFocus={focus(index)}
          onBlur={blur(index)}
          className="flex"
        >
          <ProjectCard
            title={project.name}
            description={project.summary}
            tags={project.stack}
            meta={project.meta || undefined}
            impact={project.impact || undefined}
            image={
              project.cover
                ? {
                    src: project.cover.url,
                    width: project.cover.width,
                    height: project.cover.height,
                    alt: "",
                  }
                : undefined
            }
            pattern={project.coverPattern}
            href={project.href ?? undefined}
            external={project.external}
            arrow={project.href !== null}
            headingLevel={headingLevel}
            active={active === index}
            dimmed={active !== null && active !== index}
          />
        </li>
      ))}
    </ul>
  );
}
