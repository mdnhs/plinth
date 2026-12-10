// client: controlled Basics fields, the featured switch and the cover upload row (PRJ-038)
"use client";

import { EditorCard, ToggleRow } from "@/features/content-editor/client";
import type { ProjectSnapshotRow } from "@/server/db/schema";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { Switch } from "@/shared/ui/switch";
import { HOME_PROJECTS_MAX } from "../../lib/visibility";
import { PROJECT_LIMITS } from "../../schemas/project";
import { CategoryField } from "./category-field";
import { CoverField, type CoverFieldProps } from "./cover-field";
import { CoverPatternField } from "./cover-pattern-field";

export type EditorFields = {
  value: ProjectSnapshotRow;
  update: (patch: Partial<ProjectSnapshotRow>) => void;
  errors: Record<string, string>;
  /** Validates one field path on blur (PRJ-044). */
  validate: (path: string) => void;
};

/** Basics card `163:6739` (PRJ-038): name, role, live site, Type, year, source code, featured switch, cover. */
export function BasicsCard({
  value,
  update,
  errors,
  validate,
  categories,
  featuredOthers,
  cover,
}: EditorFields & {
  categories: readonly string[];
  /** Published, shown, featured projects besides this one (OD-140). */
  featuredOthers: number;
  cover: CoverFieldProps;
}) {
  const tooManyFeatured = value.featured && featuredOthers + 1 > HOME_PROJECTS_MAX;
  return (
    <EditorCard
      slotPrefix="project"
      slot="project-basics-card"
      title="Basics"
      description="Name, your role and where it lives."
    >
      {/* Below lg, the name, role, year, live site and cover are in the mobile Basics card (PRJ-052). */}
      <div
        data-slot="project-row"
        data-testid="project-desktop-name-role"
        className="hidden grid-cols-2 items-start gap-space-4 lg:grid"
      >
        <Input
          label="Project name"
          value={value.name}
          maxLength={PROJECT_LIMITS.name}
          error={errors.name}
          onChange={(e) => update({ name: e.target.value })}
          onBlur={() => validate("name")}
        />
        <Input
          label="Your role"
          value={value.role}
          maxLength={PROJECT_LIMITS.role}
          error={errors.role}
          onChange={(e) => update({ role: e.target.value })}
          onBlur={() => validate("role")}
        />
      </div>
      <div
        data-slot="project-row"
        className="grid grid-cols-1 items-start gap-space-4 lg:grid-cols-2"
      >
        <div className="hidden lg:contents">
          <Input
            label="Live site"
            type="url"
            leadingIcon="globe-02"
            placeholder="https://"
            value={value.liveUrl ?? ""}
            error={errors.liveUrl}
            onChange={(e) => update({ liveUrl: e.target.value || null })}
            onBlur={() => validate("liveUrl")}
          />
        </div>
        <CategoryField
          value={value.category}
          options={categories}
          error={errors.category}
          onChange={(category) => update({ category })}
          onBlur={() => validate("category")}
        />
      </div>
      <div
        data-slot="project-row"
        className="grid grid-cols-1 items-start gap-space-4 lg:grid-cols-2"
      >
        <div className="hidden lg:contents">
          <Input
            label="Year"
            inputMode="numeric"
            leadingIcon="calendar-03"
            placeholder="2025"
            maxLength={4}
            value={value.year === null ? "" : String(value.year)}
            error={errors.year}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
              update({ year: digits ? Number(digits) : null });
            }}
            onBlur={() => validate("year")}
          />
        </div>
        <Input
          label="Source code"
          type="url"
          leadingIcon="github"
          placeholder="Private"
          value={value.repoUrl ?? ""}
          error={errors.repoUrl}
          helper="Leave as Private to hide the GitHub button."
          onChange={(e) => update({ repoUrl: e.target.value || null })}
          onBlur={() => validate("repoUrl")}
        />
      </div>
      <div className="flex flex-col gap-space-2">
        <ToggleRow
          slotPrefix="project"
          title="Featured on homepage"
          description="Keeps it in the first 4 of Proof of Work."
        >
          <Switch
            label="Featured on homepage"
            labelHidden
            checked={value.featured}
            onCheckedChange={(featured) => update({ featured })}
          />
        </ToggleRow>
        {tooManyFeatured ? (
          <p
            data-slot="project-featured-warning"
            className="flex items-center gap-space-1-5 text-caption leading-4 text-warning-foreground"
          >
            <Icon name="alert-circle" size={14} className="shrink-0" />
            More than 4 projects are featured; the first 4 in order are shown.
          </p>
        ) : null}
      </div>
      <div data-testid="project-desktop-cover" className="hidden lg:contents">
        <CoverField {...cover} />
        <CoverPatternField
          value={value.coverPattern}
          onChange={(coverPattern) => update({ coverPattern })}
        />
      </div>
    </EditorCard>
  );
}
