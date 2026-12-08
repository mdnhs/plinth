import type { IconName } from "@/shared/ui/icon/icons";
import type { SectionType } from "../schemas/sections";

export type SectionMeta = {
  type: SectionType;
  label: string;
  shortLabel: string;
  /** The home navbar item when it differs from `shortLabel` (OD-184: the drawn `Nav / Stack`). */
  navLabel?: string;
  icon: IconName;
  editHref: string;
  /** False keeps the section out of the home navbar and its mobile menu (TST-027, OD-230); default true. */
  inNav?: boolean;
};

export const HERO_META = {
  label: "Hero",
  summary: "Profile, cover, bio and buttons",
  icon: "user" as IconName,
  editHref: "/admin/profile",
} as const;

export const SECTION_META: Record<SectionType, SectionMeta> = {
  experience: {
    type: "experience",
    label: "Experience",
    shortLabel: "Experience",
    icon: "briefcase-01",
    editHref: "/admin/experience",
  },
  github: {
    type: "github",
    label: "GitHub contributions",
    shortLabel: "GitHub",
    icon: "github",
    editHref: "/admin/settings",
  },
  projects: {
    type: "projects",
    label: "Projects",
    shortLabel: "Projects",
    icon: "code-folder",
    editHref: "/admin/projects",
  },
  stack: {
    type: "stack",
    label: "Tech stack",
    shortLabel: "Tech stack",
    navLabel: "Stack",
    icon: "code",
    editHref: "/admin/stack",
  },
  education: {
    type: "education",
    label: "Education",
    shortLabel: "Education",
    icon: "mortarboard-01",
    editHref: "/admin/education",
  },
  blog: {
    type: "blog",
    label: "Blog",
    shortLabel: "Blog",
    icon: "note-edit",
    editHref: "/admin/blog",
  },
  testimonials: {
    type: "testimonials",
    label: "Testimonials",
    shortLabel: "Testimonials",
    icon: "user",
    editHref: "/admin/testimonials",
    inNav: false,
  },
  contact: {
    type: "contact",
    label: "Let's Talk",
    shortLabel: "Let's Talk",
    navLabel: "Contact",
    icon: "mail-01",
    editHref: "/admin/settings#contact",
    // The navbar has its own Contact Me button and the mobile menu its own Let’s Talk row (MSG-040, MSG-043).
    inNav: false,
  },
};

export function moveSection<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) {
    return [...list];
  }
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item!);
  return copy;
}

export function formatSavedTimestamp(date: Date | string | null): string {
  if (!date) return "just now";
  const time = typeof date === "string" ? new Date(date).getTime() : date.getTime();
  if (!Number.isFinite(time)) return "just now";
  const diffSec = Math.max(0, Math.round((Date.now() - time) / 1000));
  if (diffSec < 45) return "just now";
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr ago`;
  const diffDay = Math.round(diffHr / 24);
  return `${diffDay}d ago`;
}

/** The text of a section's home navbar item: `navLabel` when set, else `shortLabel`. */
export function navLabelOf(meta: Pick<SectionMeta, "navLabel" | "shortLabel">): string {
  return meta.navLabel ?? meta.shortLabel;
}

/** The lead of a section's list page (`/blog`): the entry's `listIntro`, else its home `intro` (OD-206). */
export function listIntroOf(entry: { intro?: string; listIntro?: string }): string | undefined {
  return entry.listIntro ?? entry.intro;
}

/** Whether the section is listed in the home navbar and its mobile menu (`inNav` defaults to true, TST-027). */
export function isInNav(meta: Pick<SectionMeta, "inNav">): boolean {
  return meta.inNav !== false;
}

/**
 * The home navbar (and footer menu) items of the rendered sections (PGS-063: each `id` is its section type), in page
 * order, without the `inNav: false` ones (TST-027).
 */
export function navbarSectionsOf<T extends SectionType>(
  rendered: readonly { id: T; label: string }[],
): { id: T; label: string }[] {
  return rendered
    .filter((section) => isInNav(SECTION_META[section.id]))
    .map(({ id, label }) => ({ id, label }));
}
