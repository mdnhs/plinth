// client: the interactive instance holds its own open state.
"use client";

import { useState } from "react";
import { ExperienceCard } from "@/shared/ui/experience-card";

// Figma Experience Card 20:32: Open 20:2 (760x224) and Closed 20:22 (760x144). Figma rounds line boxes
// to whole pixels (docs/figma-issues.md), so strict tests allow 0.5px. Edge case 58:361: long company,
// no logo; the summary is not clamped. The Figma renders paint the canvas grey (`border`) in the corner
// squares outside the rounded card, so the baseline frames sit on `bg-border`.
const period = "2026 – Present  ·  Lisbon, Portugal";
const noop = () => {};

export function ExperienceCardEntry() {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div
        data-figma="experience-card-open"
        className="w-[760px] bg-border [&_a_span]:min-w-[82px] [&_a_svg]:-translate-y-[0.5px]"
      >
        <ExperienceCard
          company="Company"
          role="Software Engineer"
          period={period}
          summary="Description"
          open
          onOpenChange={noop}
          detailsHref="/dev/components#experience-card"
        >
          Rich text content
        </ExperienceCard>
      </div>
      <div data-figma="experience-card-closed" className="w-[760px] bg-border">
        <ExperienceCard
          company="Company"
          role="Software Engineer"
          period={period}
          summary="Description"
          open={false}
          onOpenChange={noop}
        />
      </div>
      <div data-figma="experience-card-interactive" className="w-[760px]">
        <ExperienceCard
          company="Acme"
          role="Staff Engineer"
          period="2024 – Present  ·  Remote"
          summary="Interactive instance."
          open={open}
          onOpenChange={setOpen}
          detailsHref="/dev/components#experience-card"
        >
          Opened details
        </ExperienceCard>
      </div>
      <div data-figma="experience-card-long" className="w-[776px]">
        <ExperienceCard
          company="Acme Consulting & Software Services Limited — Portugal Development Center"
          role="Senior Frontend Engineer"
          period="Jul 2025 – Aug 2026  ·  Lisbon, Portugal"
          summary="Developed B2C and B2B applications with React, Next.js, TypeScript, and Node.js, covering REST APIs, authentication and authorization, and real-time features over WebSockets."
          open={false}
          onOpenChange={noop}
        />
      </div>
      <div data-figma="experience-card-narrow" className="w-[480px]">
        <ExperienceCard
          company="Acme Consulting & Software Services Limited — Portugal Development Center"
          role="Senior Frontend Engineer"
          period="Jul 2025 – Aug 2026  ·  Lisbon, Portugal"
          summary="Narrow column."
          open={false}
          onOpenChange={noop}
        />
      </div>
    </div>
  );
}
