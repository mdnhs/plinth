// client: device toggle of the live preview, rendered from the editor state with no requests (PRJ-043)
"use client";

import Image from "next/image";
import { useState } from "react";
import { ReadinessList } from "@/features/content-editor/client";
import type { ProjectSnapshotRow } from "@/server/db/schema";
import { Icon } from "@/shared/ui/icon/icon";
import { readinessChecks } from "../../lib/admin";
import { projectHost, projectMeta } from "../../lib/format";

const OPTION =
  "flex cursor-pointer items-start rounded-sm px-space-2 py-space-1 text-muted-foreground outline-none aria-pressed:text-foreground focus-visible:ring-focus aria-pressed:bg-background aria-pressed:shadow-xs";

/** Live preview `163:6888` and Ready to publish `163:6918` (PRJ-043). */
export function PreviewColumn({
  value,
  coverUrl,
}: {
  value: ProjectSnapshotRow;
  coverUrl: string | null;
}) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const chips = value.stack.slice(0, 3);
  const more = value.stack.length - chips.length;
  const checks = readinessChecks(value);
  const line = [projectHost(value.liveUrl), value.impact.trim()].filter(Boolean).join(" · ");
  return (
    <div data-slot="project-preview-column" className="flex flex-col gap-space-4">
      <section
        aria-label="Live preview"
        data-testid="project-live-preview"
        data-slot="project-live-preview"
        className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
      >
        {/* Header 163:6889: padding 16/12/16/16, gap 8; device toggle `muted`, padding 2, radius md. */}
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
        {/* Stage 163:6896: `surface-subtle`, padding 16; card `background`, 1px `border`, radius lg, padding 16, gap 8. */}
        <div className="flex flex-col items-center bg-surface-subtle p-space-4">
          <article
            data-testid="project-preview-card"
            data-device={device}
            className={`flex flex-col gap-space-2 rounded-lg border border-border bg-background p-space-4 ${device === "mobile" ? "w-[294px]" : "w-full"}`}
          >
            <div className="flex items-center gap-space-2-5">
              <span
                data-slot="project-preview-cover"
                className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-muted text-muted-foreground"
              >
                {coverUrl ? (
                  <Image
                    src={coverUrl}
                    alt=""
                    width={32}
                    height={32}
                    unoptimized
                    className="size-full object-cover"
                  />
                ) : (
                  <Icon name="image-01" size={16} />
                )}
              </span>
              <div className="flex min-w-px flex-1 flex-col">
                <span className="truncate text-heading-h4 text-foreground">
                  {value.name || "Project name"}
                </span>
                <span className="truncate text-caption leading-4 text-muted-foreground">
                  {projectMeta(value) || "Role · Year"}
                </span>
              </div>
            </div>
            {line ? <p className="text-caption leading-4 text-muted-foreground">{line}</p> : null}
            {value.summary ? (
              <p className="text-caption leading-4 text-foreground">{value.summary}</p>
            ) : null}
            {chips.length > 0 ? (
              <div data-slot="preview-chips" className="flex flex-wrap gap-space-1">
                {chips.map((item) => (
                  <span
                    key={item}
                    className="rounded-xs bg-muted px-space-1-5 py-space-0-5 text-caption leading-4 text-muted-foreground"
                  >
                    {item}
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

      <ReadinessList slotPrefix="project" checks={checks} />
    </div>
  );
}
