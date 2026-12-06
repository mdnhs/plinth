// client: each card's open/closed state toggles independently in the browser (EXP-062, OD-112).
"use client";

import { useState, type ReactNode } from "react";
import { ExperienceCard } from "@/shared/ui/experience-card";

export type ExperienceItemProps = {
  role: string;
  company: string;
  period: string;
  summary: string;
  detailsHref?: string;
  defaultOpen: boolean;
  headingLevel?: 2 | 3;
  /** The details, rendered on the server (`RichTextContent` card variant). */
  children?: ReactNode;
};

/** The accordion island of one timeline card: the first card starts open, the others closed (OD-112). */
export function ExperienceItem({ defaultOpen, children, ...card }: ExperienceItemProps) {
  const [open, setOpen] = useState(defaultOpen);
  // OD-135: a detail page renders per request, so "View Details" is not prefetched from every card.
  return (
    <ExperienceCard
      {...card}
      open={open}
      onOpenChange={setOpen}
      strongPresent
      detailsPrefetch={false}
    >
      {children}
    </ExperienceCard>
  );
}
