// client: the accordion toggle (Radix Collapsible) reports open changes to the caller.
"use client";

import type { ReactNode } from "react";
import { Collapsible } from "radix-ui";
import { Icon } from "@/shared/ui/icon/icon";
import { TextLink } from "@/shared/ui/text-link";

type ExperienceCardProps = {
  company: string;
  role: string;
  /** Period line, e.g. "2026 – Present  ·  Lisbon, Portugal". The word "Present" is highlighted. */
  period: string;
  summary: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Rich text shown when Open (Figma "Details (rich text from backend)"). */
  children?: ReactNode;
  /** Target of the "View Details" link shown under the details when Open; no link without it. */
  detailsHref?: string;
  /** "Present" in SemiBold, as the public page frames draw it (`I2019:1893;20:8`); the component `20:32` is Regular. */
  strongPresent?: boolean;
  /** Prefetch of the "View Details" link (off when the detail page renders per request). */
  detailsPrefetch?: boolean;
  /** Heading level of the role: 3 under a section heading (default), 2 on a page whose only heading is the h1. */
  headingLevel?: 2 | 3;
};

/*
 * Figma Experience Card 20:32 (760 wide in the variants): card surface, border, radius lg, padding 18/20,
 * gap 10. Header = role (Heading/H3), company (Label/Default), period (Body/Small, "Present" in
 * brand-foreground) and a 32px toggle; summary; Open adds a 1px separator, the details and a Text Link.
 * Plain class strings, not cn: tailwind-merge drops text-* style utilities next to text colours.
 */
export function ExperienceCard({
  company,
  role,
  period,
  summary,
  open,
  onOpenChange,
  children,
  detailsHref,
  strongPresent = false,
  headingLevel = 3,
  detailsPrefetch,
}: ExperienceCardProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const parts = period.split(/(\bPresent\b)/);
  return (
    <Collapsible.Root
      open={open}
      onOpenChange={onOpenChange}
      className="flex w-full flex-col gap-space-2-5 rounded-lg border border-border bg-card px-space-5 py-[18px] transition-[border-color,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-border-strong hover:shadow-xs"
    >
      <div className="flex items-center justify-between overflow-hidden">
        <div className="flex min-w-0 flex-1 flex-col gap-space-1-5">
          <div className="flex flex-col gap-space-0-5">
            <Heading className="text-heading-h3 text-foreground">{role}</Heading>
            <p className="text-label-default leading-5 text-muted-foreground">{company}</p>
          </div>
          <p className="text-body-small whitespace-pre-wrap text-muted-foreground">
            {parts.map((part, i) =>
              part === "Present" ? (
                <span
                  key={i}
                  className={`text-brand-foreground ${strongPresent ? "font-semibold" : ""}`}
                >
                  {part}
                </span>
              ) : (
                part
              ),
            )}
          </p>
        </div>
        <Collapsible.Trigger
          aria-label={`${role} at ${company}, details`}
          className={
            "flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-border transition-[background-color,border-color,transform] duration-200 outline-none hover:bg-accent active:scale-95 focus-visible:ring-focus " +
            (open ? "bg-accent" : "bg-background")
          }
        >
          <Icon
            name="arrow-down-01"
            size={18}
            className={`transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${open ? "rotate-180" : ""}`}
          />
        </Collapsible.Trigger>
      </div>
      <p className="text-body-small w-full overflow-hidden text-ellipsis text-muted-foreground">
        {summary}
      </p>
      <Collapsible.Content className="flex flex-col gap-space-2-5 overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
        <div className="h-px w-full bg-border" />
        <div className="flex flex-col gap-space-3-5 pt-space-1">
          <div className="text-body-small text-foreground">{children}</div>
          {detailsHref ? (
            <TextLink href={detailsHref} prefetch={detailsPrefetch}>
              View Details
            </TextLink>
          ) : null}
        </div>
      </Collapsible.Content>
    </Collapsible.Root>
  );
}
