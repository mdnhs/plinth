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
  sitePages,
  techStackGroups,
  techStackSettings,
  technologies,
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

type SampleDoc = NonNullable<typeof sitePages.$inferInsert.body>;
const h2 = (text: string) => ({
  type: "heading" as const,
  attrs: { level: 2 as const },
  content: [{ type: "text" as const, text }],
});
const p = (text: string) => ({
  type: "paragraph" as const,
  content: [{ type: "text" as const, text }],
});
const ul = (...items: string[]) => ({
  type: "bulletList" as const,
  content: items.map((text) => ({ type: "listItem" as const, content: [p(text)] })),
});

/** The drawn date of the legal pages' "Last updated · Nov 24, 2026" (`2022:2072`, PGS-003). */
export const SAMPLE_PAGES_UPDATED_AT = "2026-11-24T12:00:00.000Z";

/**
 * The sample About, Privacy Policy and Terms pages (PGS-003, OD-213), as drawn (`2022:1757` / `2022:1770`,
 * `2022:2072` / `2022:2085`, `2022:2154` / `2022:2167`): visible, About with all three sections on, Privacy hidden
 * from Google (the SEO row `2089:16736`). No `not_found` row and no footer row: both read as their defaults.
 */
export const SAMPLE_PAGES: {
  key: "about" | "privacy" | "terms";
  title: string;
  intro: string;
  body: SampleDoc;
  indexed: boolean;
}[] = [
  {
    key: "about",
    title: "About",
    intro:
      "Software engineer in Lisbon building fast, accessible products for travel and commerce.",
    body: {
      type: "doc",
      content: [
        h2("Hi, I’m Alex"),
        p(
          "I’ve spent the last four years turning messy product ideas into calm, fast interfaces — airline booking flows, OTA platforms, editors and commerce dashboards. I care about the details users feel: speed, clarity and accessibility.",
        ),
        p(
          "Outside work I write about frontend architecture, design systems and the tools that make engineering teams faster.",
        ),
      ],
    },
    indexed: true,
  },
  {
    key: "privacy",
    title: "Privacy Policy",
    intro: "How this site handles your information.",
    body: {
      type: "doc",
      content: [
        h2("What this page covers"),
        p(
          "Placeholder text — replace it with your own policy before publishing. This is not legal advice.",
        ),
        h2("Information I collect"),
        ul(
          "Messages you send through the contact form (name, email, message)",
          "Anonymous usage analytics (pages visited, device type)",
          "No cookies for advertising",
        ),
        h2("How it’s used"),
        p(
          "Your message is only used to reply to you. Analytics help me understand which pages are useful. Nothing is sold or shared with third parties.",
        ),
        h2("Your choices"),
        p("Email hello@alexrivera.dev to see, correct or delete anything you’ve sent."),
      ],
    },
    indexed: false,
  },
  {
    key: "terms",
    title: "Terms",
    intro: "The rules for using this site and its content.",
    body: {
      type: "doc",
      content: [
        h2("About these terms"),
        p(
          "Placeholder text — replace it with your own terms before publishing. This is not legal advice.",
        ),
        h2("Using this site"),
        ul(
          "Content is for personal, non-commercial reading",
          "Code snippets in blog posts may be reused with credit",
          "Don’t attempt to break or overload the site",
        ),
        h2("Work & projects"),
        p(
          "Project screenshots belong to their respective clients and are shown with permission. Freelance work is covered by a separate agreement.",
        ),
        h2("Changes"),
        p("These terms may change; the date at the top shows the latest version."),
      ],
    },
    indexed: true,
  },
];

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

/**
 * Gives the layout's `stack` entry the sample title and intro (TEC-060) when it has neither, so an owner-set or
 * test-set title is never overwritten. Idempotent; does nothing without a layout row (the default seed creates it).
 */
async function seedSampleTechStackSection(db: Db): Promise<void> {
  const [layout] = await db.select().from(homepageLayout).where(eq(homepageLayout.id, 1));
  const entry = layout?.sections.find((section) => section.type === "stack");
  if (!layout || !entry || entry.title !== undefined || entry.intro !== undefined) return;
  await db
    .update(homepageLayout)
    .set({
      sections: layout.sections.map((section) =>
        section.type === "stack" ? { ...section, ...SAMPLE_TECH_STACK_SECTION } : section,
      ),
      version: layout.version + 1,
    })
    .where(and(eq(homepageLayout.id, 1), eq(homepageLayout.version, layout.version)));
}

/**
 * Inserts the sample pages (PGS-003) as visible rows with version 1, each only when that page has no row, so an
 * owner-written or test-written page is never overwritten. Idempotent. A database without the Pages migration is
 * skipped with a warning, so the rest of the sample seed still runs.
 */
async function seedSamplePages(db: Db): Promise<void> {
  try {
    await db.select({ key: sitePages.key }).from(sitePages).limit(1);
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    console.warn("sample pages skipped: the site_pages table is missing (run the migrations)");
    return;
  }
  const updatedAt = new Date(SAMPLE_PAGES_UPDATED_AT);
  await db
    .insert(sitePages)
    .values(
      SAMPLE_PAGES.map((page) => ({
        ...structuredClone(page),
        bodyText: toPlainText(page.body, RICH_TEXT_MAX_CHARS),
        visible: true,
        options:
          page.key === "about"
            ? { showExperience: true, showEducation: true, showStack: true }
            : null,
        contentUpdatedAt: updatedAt,
        version: 1,
      })),
    )
    .onConflictDoNothing();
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
  await seedSampleTechStackSection(db);
  // Last, so a database without the Pages tables still gets everything else.
  await seedSamplePages(db);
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
