import { toPlainText } from "../../shared/lib/rich-text/plain-text";
import { RICH_TEXT_MAX_CHARS } from "../../shared/lib/rich-text/schema";
import type { Db } from "./client";
import { and, eq } from "drizzle-orm";
import {
  education,
  experience,
  type ExperienceGalleryItemRow,
  type ExperienceSnapshotRow,
  profile,
  type ProfileSnapshotRow,
  homepageLayout,
  project,
  type ProjectSnapshotRow,
  techStackGroups,
  techStackSettings,
  technologies,
  testimonials,
} from "./schema";

/**
 * SAMPLE content for tests and local development only (CLAUDE.md: sample data lives in seed scripts only).
 * It is a fictional identity: never seed it into production. Runtime code never imports this module
 * (`src/server/db/seed.test.ts` checks that); `pnpm db:seed:test` seeds it into the Neon test branch, and
 * `scripts/db-seed.mts --sample` refuses any database without the test marker.
 */
export const SAMPLE_PROFILE: ProfileSnapshotRow = {
  fullName: "Alex Rivera",
  location: "Lisbon, Portugal",
  headline: "Software Engineer · Web & Mobile",
  tagline:
    "Frontend engineer for booking, travel and commerce products — Next.js, TypeScript, design systems.",
  bio: "I design and build fast, accessible web products from the first sketch to production. Right now I'm focused on clean interfaces, solid APIs, and the small details that make software feel effortless.",
  avatarKey: null,
  avatarVariants: [],
  resumeKey: null,
  resumeFileName: null,
  resumeSizeBytes: null,
  resumeUploadedAt: null,
  primaryCtaLabel: "Contact Me",
  secondaryCtaLabel: "View Resume",
  coverBgKey: "PatternWaves",
  coverBgConfig: {
    useBrandColors: true,
    speed: 40,
    intensity: 70,
    pauseOffscreen: true,
  },
  showStatusBadge: true,
  openToWork: false,
  socialLinks: [
    { id: "social-github", platform: "github", url: "https://github.com/alexrivera", enabled: true },
    {
      id: "social-linkedin",
      platform: "linkedin",
      url: "https://linkedin.com/in/alexrivera",
      enabled: true,
    },
    {
      id: "social-facebook",
      platform: "facebook",
      url: "https://facebook.com/alexrivera",
      enabled: true,
    },
    { id: "social-email", platform: "email", url: "hello@alexrivera.dev", enabled: true },
  ],
};

/** A sample gallery photo: fictional upload keys in the server-generated shape (no object exists in storage). */
function samplePhoto(n: number, caption: string): ExperienceGalleryItemRow {
  const base = `uploads/2026/5a3e0000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  return {
    id: `sample-photo-${n}`,
    key: `${base}-w1600.webp`,
    variants: [
      { key: `${base}-w480.webp`, width: 480, height: 320 },
      { key: `${base}-w960.webp`, width: 960, height: 640 },
      { key: `${base}-w1600.webp`, width: 1600, height: 1067 },
    ],
    width: 1600,
    height: 1067,
    caption,
  };
}

const paragraph = (text: string) => ({
  type: "paragraph" as const,
  content: [{ type: "text" as const, text }],
});

/** SAMPLE roles (EXP-002): three fictional published roles with galleries, newest first. Never seeded in production. */
export const SAMPLE_EXPERIENCE: ExperienceSnapshotRow[] = [
  {
    slug: "harbor-travel",
    role: "Senior Frontend Engineer",
    company: "Harbor Travel",
    location: "Lisbon, Portugal",
    employmentType: "full-time",
    startMonth: "2025-09",
    endMonth: null,
    isCurrent: true,
    logoKey: null,
    logoVariants: [],
    summary: "Leading the booking web app: search, checkout and the shared design system.",
    details: {
      type: "doc",
      content: [
        paragraph("Rebuilt the search and checkout flows in Next.js with a typed API layer."),
        paragraph("Started the shared design system used by four product teams."),
      ],
    },
    skills: ["Next.js", "TypeScript", "React", "Design systems"],
    gallery: [samplePhoto(1, "Checkout redesign"), samplePhoto(2, "Search results"), samplePhoto(3, "")],
    metaTitle: "",
    metaDescription: "",
    ogImageKey: null,
    showOnHomepage: true,
    showDetailsLink: true,
  },
  {
    slug: "kettle-labs",
    role: "Frontend Engineer",
    company: "Kettle Labs",
    location: "Remote",
    employmentType: "full-time",
    startMonth: "2023-01",
    endMonth: "2025-08",
    isCurrent: false,
    logoKey: null,
    logoVariants: [],
    summary: "Built the merchant dashboard and the storefront theme engine for a commerce platform.",
    details: {
      type: "doc",
      content: [paragraph("Shipped the merchant dashboard and a theme engine used by 2,000 stores.")],
    },
    skills: ["React", "Redux", "Node.js"],
    gallery: [samplePhoto(4, "Merchant dashboard"), samplePhoto(5, "Theme editor")],
    metaTitle: "",
    metaDescription: "",
    ogImageKey: null,
    showOnHomepage: true,
    showDetailsLink: true,
  },
  {
    slug: "kettle-labs-2",
    role: "Frontend Intern",
    company: "Kettle Labs",
    location: "Porto, Portugal",
    employmentType: "internship",
    startMonth: "2022-06",
    endMonth: "2022-12",
    isCurrent: false,
    logoKey: null,
    logoVariants: [],
    summary: "Built internal tools and the first version of the storefront component library.",
    details: { type: "doc", content: [paragraph("Built internal tools for the support team.")] },
    skills: ["React", "CSS"],
    gallery: [samplePhoto(6, "Component library")],
    metaTitle: "",
    metaDescription: "",
    ogImageKey: null,
    showOnHomepage: true,
    showDetailsLink: true,
  },
];

/** A sample project cover (3:2): fictional upload keys in the server-generated shape (no object exists in storage). */
function sampleCover(n: number): Pick<ProjectSnapshotRow, "coverKey" | "coverVariants"> {
  const base = `uploads/2026/5a3e0000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  return {
    coverKey: `${base}-w1600.webp`,
    coverVariants: [
      { key: `${base}-w480.webp`, width: 480, height: 320 },
      { key: `${base}-w960.webp`, width: 960, height: 640 },
      { key: `${base}-w1600.webp`, width: 1600, height: 1067 },
    ],
  };
}

const sampleProject = (
  values: Pick<
    ProjectSnapshotRow,
    "slug" | "name" | "role" | "category" | "year" | "liveUrl" | "summary" | "impact" | "stack"
  > &
    Partial<ProjectSnapshotRow>,
): ProjectSnapshotRow => ({
  repoUrl: null,
  featured: false,
  coverKey: null,
  coverVariants: [],
  details: { type: "doc", content: [paragraph(values.summary)] },
  gallery: [],
  metaTitle: "",
  metaDescription: "",
  ogImageKey: null,
  showOnHomepage: true,
  showCaseStudy: true,
  ...values,
});

/**
 * SAMPLE projects (PRJ-002): four fictional published projects with covers, one with a gallery, in the categories the
 * `/projects` filter draws (OD-139). Never seeded in production.
 */
export const SAMPLE_PROJECTS: ProjectSnapshotRow[] = [
  sampleProject({
    slug: "skyvoya",
    name: "Skyvoya",
    role: "Lead frontend engineer",
    category: "Web apps",
    year: 2025,
    liveUrl: "https://skyvoya.example.com",
    featured: true,
    ...sampleCover(101),
    summary: "A flight and stay booking app with a three-step checkout and live fare search.",
    impact: "Checkout conversion up 18%",
    stack: ["Next.js", "TypeScript", "Tailwind CSS", "Postgres"],
    gallery: [samplePhoto(102, "Fare search"), samplePhoto(103, "Checkout")],
  }),
  sampleProject({
    slug: "tripwell",
    name: "Tripwell",
    role: "Full-stack engineer",
    category: "Platforms",
    year: 2024,
    liveUrl: "https://tripwell.example.com",
    ...sampleCover(104),
    summary: "A trip planning platform where groups share itineraries, budgets and bookings.",
    impact: "40k monthly planners",
    stack: ["React", "Node.js", "Postgres"],
  }),
  sampleProject({
    slug: "canvasly",
    name: "Canvasly",
    role: "Plugin author",
    category: "Plugins",
    year: 2024,
    liveUrl: "https://canvasly.example.com",
    repoUrl: "https://github.com/example/canvasly",
    ...sampleCover(105),
    summary: "A design tool plugin that turns layers into responsive layout code.",
    impact: "12k installs",
    stack: ["TypeScript", "React"],
  }),
  sampleProject({
    slug: "basketly",
    name: "Basketly",
    role: "Frontend engineer",
    category: "Dashboards",
    year: 2023,
    liveUrl: "https://basketly.example.com",
    ...sampleCover(106),
    summary: "A sales dashboard for small shops: orders, stock and daily revenue at a glance.",
    impact: "Reports in 2 s instead of 20 s",
    stack: ["Next.js", "TypeScript", "Recharts"],
  }),
];

/**
 * The sample education entry (EDU-002): shown, no logo (the public tile shows the institution initials, OD-95). The
 * logo variants follow from the logo key in the app; the sample has none.
 */
export const SAMPLE_EDUCATION: Omit<
  typeof education.$inferInsert,
  "id" | "position" | "version"
>[] = [
  {
    type: "degree",
    degree: "BSc in Computer Science and Engineering",
    institution: "Westbrook Institute of Technology",
    location: "Lisbon, Portugal",
    startYear: 2019,
    endYear: 2023,
    result: "CGPA 3.50 / 4.00",
    logoKey: null,
    logoVariants: [],
    visible: true,
  },
];

/**
 * The sample tech stack (TEC-002, OD-176): the home-drawn groups and 18 technologies, monograms only and no logos.
 * An empty monogram is derived from the name on the site (TEC-011: Next.js shows "N", OD-177); the others are the
 * drawn monograms. Display settings stay at the defaults (OD-175).
 */
export const SAMPLE_TECH_STACK: {
  name: string;
  technologies: { name: string; monogram: string }[];
}[] = [
  {
    name: "Frontend",
    technologies: [
      { name: "Next.js", monogram: "" },
      { name: "React", monogram: "" },
      { name: "TypeScript", monogram: "" },
      { name: "Tailwind CSS", monogram: "" },
      { name: "shadcn/ui", monogram: "" },
      { name: "Redux", monogram: "Rx" },
      { name: "Zustand", monogram: "Z" },
    ],
  },
  {
    name: "Backend & data",
    technologies: [
      { name: "Node.js", monogram: "Nd" },
      { name: "PostgreSQL", monogram: "Pg" },
      { name: "GraphQL", monogram: "GQ" },
      { name: "REST APIs", monogram: "{ }" },
      { name: "WebSockets", monogram: "WS" },
    ],
  },
  {
    name: "Tools & AI",
    technologies: [
      { name: "Figma", monogram: "" },
      { name: "GitHub", monogram: "" },
      { name: "VS Code", monogram: "" },
      { name: "Claude", monogram: "" },
      { name: "OpenAI", monogram: "" },
      { name: "MCP", monogram: "" },
    ],
  },
];

/** The sample title and intro of the home Tech Stack section (TEC-002, TEC-060, OD-104), as drawn (`2019:2419`). */
export const SAMPLE_TECH_STACK_SECTION = {
  title: "Tech Stack",
  intro: "Tools and technologies I use to design, build and ship products.",
} as const;

/**
 * The sample testimonials (TST-002, OD-238): three fictional people with the quotes, roles and companies drawn on the
 * 1920 home (`125:360`, `125:370`, `125:380`), whose names derive the drawn initials HS, PD and PO (no override), all
 * shown, no photos. No real person is named.
 */
export const SAMPLE_TESTIMONIALS: Omit<
  typeof testimonials.$inferInsert,
  "id" | "position" | "version"
>[] = [
  {
    quote:
      "Alex turned a messy booking flow into something our whole team could reason about. Reviews got faster and bugs got rarer.",
    authorName: "Hana Sato",
    authorRole: "Engineering Lead",
    company: "Halcyon",
    initials: "",
    avatarKey: null,
    avatarVariants: [],
    visible: true,
  },
  {
    quote:
      "He cares about the details users never notice until they’re missing — keyboard support, loading states, empty states.",
    authorName: "Priya Desai",
    authorRole: "Product Designer",
    company: "Kestrel Labs",
    initials: "",
    avatarKey: null,
    avatarVariants: [],
    visible: true,
  },
  {
    quote:
      "Reliable, clear in code review, and quick to pick up new tools. Our design system adoption doubled after his rework.",
    authorName: "Pablo Ortiz",
    authorRole: "Product Owner",
    company: "Basketly",
    initials: "",
    avatarKey: null,
    avatarVariants: [],
    visible: true,
  },
];

/** The sample title and intro of the home Testimonials section (TST-002, TST-060, OD-104), as drawn (`125:345`). */
export const SAMPLE_TESTIMONIALS_SECTION = {
  title: "Testimonials",
  intro: "What teammates and clients say about working with me.",
} as const;

/** SQLSTATE 42P01 (undefined table), directly or as the `cause` Drizzle wraps the driver error in. */
function isMissingTable(error: unknown): boolean {
  const code = (e: unknown) => (e && typeof e === "object" && "code" in e ? e.code : undefined);
  return code(error) === "42P01" || code((error as { cause?: unknown } | null)?.cause) === "42P01";
}

/**
 * Inserts the sample projects as published rows into an empty `project` table. Idempotent. A database without
 * migration `0010` is skipped with a warning, so the rest of the sample seed still runs.
 */
async function seedSampleProjects(db: Db): Promise<void> {
  let existing: { id: string }[];
  try {
    existing = await db.select({ id: project.id }).from(project).limit(1);
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    console.warn("sample projects skipped: the project table is missing (run the migrations)");
    return;
  }
  if (existing.length > 0) return;
  const now = new Date();
  await db.insert(project).values(
    SAMPLE_PROJECTS.map((item, position) => ({
      ...structuredClone(item),
      detailsText: toPlainText(item.details, RICH_TEXT_MAX_CHARS),
      status: "published" as const,
      position,
      publishedAt: now,
    })),
  );
}

/**
 * Inserts the sample education entries into an empty `education` table, in order. Idempotent. A database without
 * migration `0011` is skipped with a warning, so the rest of the sample seed still runs.
 */
async function seedSampleEducation(db: Db): Promise<void> {
  let existing: { id: string }[];
  try {
    existing = await db.select({ id: education.id }).from(education).limit(1);
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    console.warn("sample education skipped: the education table is missing (run the migrations)");
    return;
  }
  if (existing.length > 0) return;
  await db
    .insert(education)
    .values(SAMPLE_EDUCATION.map((entry, position) => ({ ...structuredClone(entry), position })));
}

/**
 * Inserts the sample tech stack into an empty `tech_stack_groups` table (groups and technologies in order, every
 * technology shown) and the settings row with the defaults. Idempotent. A database without migration `0012` is
 * skipped with a warning, so the rest of the sample seed still runs.
 */
async function seedSampleTechStack(db: Db): Promise<void> {
  let existing: { id: string }[];
  try {
    existing = await db.select({ id: techStackGroups.id }).from(techStackGroups).limit(1);
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    console.warn(
      "sample tech stack skipped: the tech stack tables are missing (run the migrations)",
    );
    return;
  }
  if (existing.length > 0) return;
  await db.transaction(async (tx) => {
    const groups = await tx
      .insert(techStackGroups)
      .values(SAMPLE_TECH_STACK.map((group, position) => ({ name: group.name, position })))
      .returning({ id: techStackGroups.id, position: techStackGroups.position });
    const ids = new Map(groups.map((group) => [group.position, group.id]));
    await tx.insert(technologies).values(
      SAMPLE_TECH_STACK.flatMap((group, groupPosition) =>
        group.technologies.map((tech, position) => ({
          ...tech,
          groupId: ids.get(groupPosition)!,
          position,
          visible: true,
        })),
      ),
    );
    await tx.insert(techStackSettings).values({ id: 1 }).onConflictDoNothing();
  });
}

/** The sample title and intro each layout entry gets (TEC-060, TST-060), by section type. */
const SAMPLE_SECTION_TEXTS = {
  stack: SAMPLE_TECH_STACK_SECTION,
  testimonials: SAMPLE_TESTIMONIALS_SECTION,
} as const;

/**
 * Gives the layout's `stack` and `testimonials` entries their sample title and intro when an entry has neither, so an
 * owner-set or test-set title is never overwritten. A layout stored before the `testimonials` type existed gets the
 * entry appended (visible, last), as the layout read does (TST-026). One layout write (the version moves by one at
 * most). Idempotent; does nothing without a layout row (the default seed creates it).
 */
async function seedSampleSectionTexts(db: Db): Promise<void> {
  const [layout] = await db.select().from(homepageLayout).where(eq(homepageLayout.id, 1));
  if (!layout) return;
  type Entry = (typeof layout.sections)[number];
  const sections: Entry[] = layout.sections.some((section) => section.type === "testimonials")
    ? layout.sections
    : [...layout.sections, { type: "testimonials", visible: true }];
  const needsText = (section: Entry) =>
    section.type in SAMPLE_SECTION_TEXTS &&
    section.title === undefined &&
    section.intro === undefined;
  if (!sections.some(needsText)) return;
  await db
    .update(homepageLayout)
    .set({
      sections: sections.map((section) =>
        needsText(section)
          ? {
              ...section,
              ...SAMPLE_SECTION_TEXTS[section.type as keyof typeof SAMPLE_SECTION_TEXTS],
            }
          : section,
      ),
      version: layout.version + 1,
    })
    .where(and(eq(homepageLayout.id, 1), eq(homepageLayout.version, layout.version)));
}

/**
 * Inserts the sample testimonials into an empty `testimonials` table, in order. Idempotent. A database without the
 * testimonials migration is skipped with a warning, so the rest of the sample seed still runs.
 */
async function seedSampleTestimonials(db: Db): Promise<void> {
  let existing: { id: string }[];
  try {
    existing = await db.select({ id: testimonials.id }).from(testimonials).limit(1);
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    console.warn(
      "sample testimonials skipped: the testimonials table is missing (run the migrations)",
    );
    return;
  }
  if (existing.length > 0) return;
  await db
    .insert(testimonials)
    .values(SAMPLE_TESTIMONIALS.map((item, position) => ({ ...structuredClone(item), position })));
}

/** Inserts the sample profile as a published row (`id = 1`) when no profile exists yet. Idempotent. */
export async function seedSample(db: Db): Promise<void> {
  const { resumeUploadedAt, coverBgConfig, socialLinks, avatarVariants, ...rest } = SAMPLE_PROFILE;
  await db
    .insert(profile)
    .values({
      id: 1,
      ...rest,
      avatarVariants: avatarVariants.map((v) => ({ ...v })),
      resumeUploadedAt: resumeUploadedAt ? new Date(resumeUploadedAt) : null,
      coverBgConfig: { ...coverBgConfig },
      socialLinks: socialLinks.map((link) => ({ ...link })),
      publishedAt: new Date(),
    })
    .onConflictDoNothing();

  // The sample roles only go into an empty table, so re-running the seed never duplicates them.
  const existing = await db.select({ id: experience.id }).from(experience).limit(1);
  if (existing.length === 0) await seedSampleExperience(db);

  // Last, so a database without the `project` table still gets the profile and roles.
  await seedSampleProjects(db);
  // After the projects, so a database without the `education` table still gets everything else.
  await seedSampleEducation(db);
  // Last, so a database without the tech stack tables still gets everything else.
  await seedSampleTechStack(db);
  // Last, so a database without the testimonials table still gets everything else.
  await seedSampleTestimonials(db);
  await seedSampleSectionTexts(db);
}

async function seedSampleExperience(db: Db): Promise<void> {
  const now = new Date();
  await db.insert(experience).values(
    SAMPLE_EXPERIENCE.map((role, position) => ({
      ...structuredClone(role),
      detailsText: toPlainText(role.details, RICH_TEXT_MAX_CHARS),
      status: "published" as const,
      position,
      publishedAt: now,
    })),
  );
}
