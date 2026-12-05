// client: device toggle of the live preview, rendered from the editor state with no requests (EXP-041)
"use client";

import { useId, useState } from "react";
import type { ExperienceSnapshotRow } from "@/server/db/schema";
import { Icon } from "@/shared/ui/icon/icon";
import { readinessChecks } from "../../lib/admin";
import { formatMonth } from "../../lib/period";
import { LogoTile } from "./logo-tile";

const OPTION =
  "flex cursor-pointer items-start rounded-sm px-space-2 py-space-1 text-muted-foreground outline-none aria-pressed:text-foreground focus-visible:ring-focus aria-pressed:bg-background aria-pressed:shadow-xs";

/** Live preview `100:5325` and Ready to publish `100:5355`. */
export function PreviewColumn({
  value,
  logoUrl,
}: {
  value: ExperienceSnapshotRow;
  logoUrl: string | null;
}) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const readyTitleId = useId();
  const chips = value.skills.slice(0, 3);
  const more = value.skills.length - chips.length;
  const checks = readinessChecks(value);
  return (
    <div data-slot="experience-preview-column" className="flex flex-col gap-space-4">
      <section
        aria-label="Live preview"
        data-testid="experience-live-preview"
        data-slot="experience-live-preview"
        className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
      >
        {/* Header 100:5326: padding 16/12/16/16, gap 8; device toggle `muted`, padding 2, radius md. */}
        <div className="flex items-center gap-space-2 border-b border-border py-space-4 pr-space-3 pl-space-4">
          <span className="min-w-px flex-1 text-label-small leading-[18px] text-foreground">
            Live preview
          </span>
          <div className="flex gap-space-0-5 rounded-md bg-muted p-space-0-5">
            <button
              type="button"
              aria-label="Desktop preview"
              aria-pressed={device === "desktop"}
              onClick={() => setDevice("desktop")}
              className={OPTION}
            >
              <Icon name="laptop" size={16} />
            </button>
            <button
              type="button"
              aria-label="Mobile preview"
              aria-pressed={device === "mobile"}
              onClick={() => setDevice("mobile")}
              className={OPTION}
            >
              <Icon name="smartphone" size={16} />
            </button>
          </div>
        </div>
        {/* Stage 100:5333: `surface-subtle`, padding 16; card `background`, 1px `border`, radius lg, padding 16, gap 8. */}
        <div className="flex flex-col items-center bg-surface-subtle p-space-4">
          <article
            data-testid="experience-preview-card"
            data-device={device}
            className={`flex flex-col gap-space-2 rounded-lg border border-border bg-background p-space-4 ${device === "mobile" ? "w-[294px]" : "w-full"}`}
          >
            <div className="flex items-center gap-space-2-5">
              <LogoTile company={value.company} logoUrl={logoUrl} size={32} />
              <div className="flex min-w-px flex-1 flex-col">
                <span className="truncate text-heading-h4 text-foreground">
                  {value.role || "Role"}
                </span>
                <span className="truncate text-caption leading-4 text-muted-foreground">
                  {value.company || "Company"}
                </span>
              </div>
            </div>
            <p className="text-caption leading-4 text-muted-foreground">
              {value.startMonth ? formatMonth(value.startMonth) : "Start"} –{" "}
              {value.isCurrent ? (
                <span className="text-brand-foreground">Present</span>
              ) : value.endMonth ? (
                formatMonth(value.endMonth)
              ) : (
                "End"
              )}
              {value.location ? ` · ${value.location}` : ""}
            </p>
            {value.summary ? (
              <p className="text-caption leading-4 text-foreground">{value.summary}</p>
            ) : null}
            {chips.length > 0 ? (
              <div data-slot="preview-chips" className="flex flex-wrap gap-space-1">
                {chips.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-xs bg-muted px-space-1-5 py-space-0-5 text-caption leading-4 text-muted-foreground"
                  >
                    {skill}
                  </span>
                ))}
                {more > 0 ? (
                  <span className="rounded-xs bg-muted px-space-1-5 py-space-0-5 text-caption leading-4 text-muted-foreground">
                    +{more}
                  </span>
                ) : null}
              </div>
            ) : null}
          </article>
        </div>
        <div className="flex items-center gap-space-1-5 px-space-4 pt-space-2-5 pb-space-3 text-caption leading-4 text-muted-foreground">
          <Icon name="refresh" size={14} />
          Updates as you type
        </div>
      </section>

      <section
        aria-labelledby={readyTitleId}
        data-testid="experience-ready"
        data-slot="experience-ready"
        className="flex flex-col gap-space-2-5 rounded-xl border border-border bg-card p-space-4 shadow-sm"
      >
        <h2 id={readyTitleId} className="text-label-small leading-[18px] text-foreground">
          Ready to publish
        </h2>
        <ul className="flex flex-col gap-space-2-5">
          {checks.map((check) => (
            <li
              key={check.id}
              data-met={check.met}
              className={`flex items-center gap-space-2 text-caption leading-4 ${check.met ? "text-foreground" : "text-muted-foreground"}`}
            >
              {check.met ? (
                <Icon name="checkmark-circle-02" size={16} className="shrink-0 text-success" />
              ) : (
                <Icon name="alert-circle" size={16} className="shrink-0 text-warning" />
              )}
              <span data-slot="check-label">{check.label}</span>
              <span className="sr-only">{check.met ? "(done)" : "(not yet)"}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
