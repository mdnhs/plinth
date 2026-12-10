import { toPlainText } from "../../shared/lib/rich-text/plain-text";
import { RICH_TEXT_MAX_CHARS } from "../../shared/lib/rich-text/schema";
import type { Db } from "./client";
import { and, eq, isNull, ne } from "drizzle-orm";
import type { RichTextBlock, RichTextDoc } from "../../shared/lib/rich-text/types";
import {
  blogPost,
  type BlogPostSnapshotRow,
  contactSettings,
  education,
  githubSnapshot,
  experience,
  type ExperienceGalleryItemRow,
  type ExperienceSnapshotRow,
  profile,
  type ProfileSnapshotRow,
  homepageLayout,
  project,
  type ProjectSnapshotRow,
  sitePages,
  siteSettings,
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
    {
      id: "social-github",
      platform: "github",
      url: "https://github.com/alexrivera",
      enabled: true,
    },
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
    gallery: [
      samplePhoto(1, "Checkout redesign"),
      samplePhoto(2, "Search results"),
      samplePhoto(3, ""),
    ],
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
    summary:
      "Built the merchant dashboard and the storefront theme engine for a commerce platform.",
    details: {
      type: "doc",
      content: [
        paragraph("Shipped the merchant dashboard and a theme engine used by 2,000 stores."),
      ],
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
  coverPattern: null,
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

/**
 * Word-like segments with the fixed "en" locale, as the blog counts words (BLG-011). A copy, because server code may
 * not import a feature's internals; `blog-sample.test.ts` checks the sample reading times with the feature's own
 * `countWords`, so the two cannot drift unnoticed.
 */
function countWords(text: string): number {
  let words = 0;
  for (const segment of new Intl.Segmenter("en", { granularity: "word" }).segment(text))
    if (segment.isWordLike) words += 1;
  return words;
}

/** Filler sentences of the sample post bodies: plain words only, so every counter agrees on their length. */
const SAMPLE_BODY_SENTENCES = [
  "A small decision made early tends to shape every screen that follows it.",
  "We wrote the rule down first and only then changed the code to match it.",
  "Measuring before and after kept the discussion honest and short.",
  "Each step shipped on its own so the team could stop at any point without breaking the product.",
  "The hardest part was naming things in a way that both designers and engineers could read.",
  "Reviews got faster once the patterns were written next to the components that used them.",
  "We kept a short list of the trade offs we accepted and why we accepted them.",
  "Users never saw the refactor; they only noticed that pages felt quicker and more consistent.",
];

/**
 * A sample body of exactly `words` words (BLG-011: the drawn reading time follows from the word count, never from an
 * override): the given opening blocks, then paragraphs of filler sentences, the last one cut to the exact count.
 */
function sampleBody(words: number, opening: RichTextBlock[] = []): RichTextDoc {
  const blocks: RichTextBlock[] = [...opening];
  let count = countWords(toPlainText({ type: "doc", content: blocks }, 100_000));
  let sentence = 0;
  while (count < words) {
    const paragraph: string[] = [];
    for (let i = 0; i < 4 && count < words; i += 1) {
      const next = SAMPLE_BODY_SENTENCES[sentence % SAMPLE_BODY_SENTENCES.length]!;
      sentence += 1;
      const room = words - count;
      const tokens = next.split(" ");
      const taken = tokens.slice(0, room).join(" ");
      paragraph.push(tokens.length > room ? `${taken}.` : taken);
      count += Math.min(room, tokens.length);
    }
    blocks.push({ type: "paragraph", content: [{ type: "text", text: paragraph.join(" ") }] });
  }
  return { type: "doc", content: blocks };
}

/** The drawn article of the post page (`63:853`): heading, paragraph, list and blockquote. */
const SAMPLE_DRAWN_ARTICLE: RichTextBlock[] = [
  { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Why tokens first" }] },
  {
    type: "paragraph",
    content: [
      {
        type: "text",
        text: "Sample article text: the CMS content renders here using the rich text styles \u2014 paragraphs in Body/Default, headings in Bricolage, lists, quotes and code blocks exactly as in the style guide.",
      },
    ],
  },
  {
    type: "bulletList",
    content: [
      "Start with colour, radius and spacing tokens",
      "Build variants on top of the tokens",
      "Document usage next to the component",
    ].map((text) => ({
      type: "listItem" as const,
      content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
    })),
  },
  {
    type: "blockquote",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Consistency is a feature your users feel before they can name it.",
          },
        ],
      },
    ],
  },
];

function samplePost(
  values: Pick<BlogPostSnapshotRow, "slug" | "title" | "excerpt" | "tags" | "body"> &
    Partial<BlogPostSnapshotRow>,
): BlogPostSnapshotRow {
  return {
    coverKey: null,
    coverVariants: [],
    coverAlt: "",
    pinned: false,
    showOnHomepage: true,
    metaTitle: "",
    metaDescription: "",
    ogImageKey: null,
    publishDate: null,
    ...values,
  };
}

/** Words of a drawn reading time: the middle of its minute (6 min = 1,001..1,200 words, BLG-011). */
const wordsFor = (minutes: number) => minutes * 200 - 100;

/**
 * SAMPLE blog posts (BLG-002): the six rows of the drawn `/blog` list (`63:962`) with their dates and reading times,
 * tags covering the four drawn chips (most used first: Design Systems, AI & Agents, Performance, Next.js; the first
 * tag is the post's topic, OD-188), the first post pinned with the drawn article (`63:853`). `publishedAt` is noon
 * UTC of the drawn date. Never seeded in production.
 */
export const SAMPLE_BLOG_POSTS: (BlogPostSnapshotRow & { publishedAt: string; minutes: number })[] =
  [
    {
      ...samplePost({
        slug: "building-a-design-system-with-shadcn-ui-and-tailwind",
        title: "Building a design system with shadcn/ui and Tailwind",
        excerpt:
          "Tokens, variants, and the small decisions that keep a component library consistent as it grows.",
        tags: ["Design Systems"],
        body: sampleBody(wordsFor(6), SAMPLE_DRAWN_ARTICLE),
        pinned: true,
        ...sampleCover(201),
      }),
      publishedAt: "2026-11-12T12:00:00.000Z",
      minutes: 6,
    },
    {
      ...samplePost({
        slug: "automating-frontend-work-with-claude-code-and-mcp",
        title: "Automating frontend work with Claude Code and MCP",
        excerpt:
          "How coding agents, tool calling, and MCP servers fit into a day-to-day frontend workflow.",
        tags: ["AI & Agents"],
        body: sampleBody(wordsFor(8)),
        ...sampleCover(202),
      }),
      publishedAt: "2026-10-28T12:00:00.000Z",
      minutes: 8,
    },
    {
      ...samplePost({
        slug: "cutting-initial-page-load-by-30-in-a-next-js-app",
        title: "Cutting initial page load by 30% in a Next.js app",
        excerpt: "What we measured, what we changed, and which fixes actually moved the numbers.",
        tags: ["Performance", "Next.js"],
        body: sampleBody(wordsFor(5)),
        ...sampleCover(203),
      }),
      publishedAt: "2026-09-15T12:00:00.000Z",
      minutes: 5,
    },
    {
      ...samplePost({
        slug: "role-based-access-control-in-a-b2b-booking-platform",
        title: "Role-based access control in a B2B booking platform",
        excerpt: "Modelling roles and permissions so the UI and the API agree on who can do what.",
        tags: ["Design Systems"],
        body: sampleBody(wordsFor(7)),
        ...sampleCover(204),
      }),
      publishedAt: "2026-08-20T12:00:00.000Z",
      minutes: 7,
    },
    {
      ...samplePost({
        slug: "migrating-a-legacy-codebase-to-typescript-one-module-at-a-time",
        title: "Migrating a legacy codebase to TypeScript, one module at a time",
        excerpt:
          "A pragmatic order of operations that kept the team shipping during the migration.",
        tags: ["Design Systems", "AI & Agents"],
        body: sampleBody(wordsFor(4)),
        ...sampleCover(205),
      }),
      publishedAt: "2026-07-09T12:00:00.000Z",
      minutes: 4,
    },
    {
      ...samplePost({
        slug: "building-an-image-editor-plugin-with-konva",
        title: "Building an image editor plugin with Konva",
        excerpt:
          "Canvas rendering, export pipelines, and keeping large images smooth in the browser.",
        tags: ["Performance"],
        body: sampleBody(wordsFor(6)),
        ...sampleCover(206),
      }),
      publishedAt: "2026-06-18T12:00:00.000Z",
      minutes: 6,
    },
  ];

/**
 * The sample never-published draft (BLG-002, the admin draft row `98:3289`): no excerpt, a 2 min body, the drawn
 * tags and the drawn (edited) slug (OD-195), last edited 3 hours before the seed ran.
 */
export const SAMPLE_BLOG_DRAFT: BlogPostSnapshotRow & { minutes: number } = {
  ...samplePost({
    slug: "zustand-vs-redux-booking-flow",
    title: "Zustand vs Redux for a booking flow",
    excerpt: "",
    tags: ["State management", "React"],
    body: sampleBody(wordsFor(2)),
  }),
  minutes: 2,
};

/** The sample intros of the blog section (OD-206): the home header (`54:3746`) and the `/blog` lead (`63:947`). */
export const SAMPLE_BLOG_SECTION = {
  intro: "Notes on frontend architecture, tooling and performance.",
  listIntro: "Notes on frontend architecture, design systems, and AI-assisted development.",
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

/** The sample contact email (MSG-002, OD-241), as drawn in the Direct inbox (`36:238`); stored in site settings. */
export const SAMPLE_CONTACT_EMAIL = "hello@alexrivera.dev";

/** The sample "Good to know" body of the Contact page, as drawn (`2022:1629`). */
const SAMPLE_CONTACT_PAGE_BODY: RichTextDoc = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Good to know" }] },
    {
      type: "bulletList",
      content: [
        "Open to full-time roles and freelance projects",
        "Based in Lisbon (WET), happy to overlap with US and EU hours",
        "Most freelance projects run 4–12 weeks",
      ].map((text) => ({ type: "listItem" as const, content: [paragraph(text)] })),
    },
  ],
};

/**
 * The sample contact settings (MSG-002, OD-241): the drawn Let's Talk availability line and Book a call link
 * (`125:1297`, a `.test` URL), the drawn topics and quick replies (`99:3684`, `95:2307`) and the drawn Contact page
 * (`2022:1616`, `2022:1627`). Everything else keeps the defaults.
 */
export const SAMPLE_CONTACT_SETTINGS = {
  replyTimeLabel: "Usually replies within 24 hours",
  bookCallLabel: "Book a 15-min call",
  bookCallUrl: "https://cal.example.test/alex/15min",
  topics: ["Job", "Freelance", "Collaboration", "Speaking", "Just saying hi"],
  quickReplies: ["Thanks, will reply soon", "Let’s schedule a call"],
  pageTitle: "Let’s talk",
  pageIntro: "Tell me about your project, role or idea. I usually reply within 24 hours.",
  pageBody: SAMPLE_CONTACT_PAGE_BODY,
} as const;

/** The sample title and intro of the home Let's Talk section (MSG-070, OD-104), as drawn (`55:335`). */
export const SAMPLE_CONTACT_SECTION = {
  title: "Let's Talk",
  intro: "Have a role or project in mind? I usually reply within 24 hours.",
} as const;

/** The sample GitHub handle (GHB-090), as drawn in the section header suffix (`55:303`) and the admin helper. */
export const SAMPLE_GITHUB_USERNAME = "alexrivera";

/** The sample title and intro of the home GitHub section (GHB-060, OD-104), as drawn (`55:303`). */
export const SAMPLE_GITHUB_SECTION = {
  title: "GitHub Contributions",
  intro: "Day-to-day commits across work and side projects.",
} as const;

/**
 * The drawn contribution calendar of `34:251` (GHB-090): one string per Sunday-first column, one digit per day, the
 * digit being the heat level in the cell's layer name. The first day is 2025-11-23, the last 2026-11-23 (the last
 * column holds two days); the footer draws a total of 1045. `seed.test.ts` proves it equals the e2e Figma fixture.
 */
const SAMPLE_GITHUB_LEVEL_COLUMNS = [
  "0121114",
  "1110231",
  "0111021",
  "3201031",
  "1110043",
  "2222110",
  "0210111",
  "0104104",
  "0211412",
  "0121220",
  "0021111",
  "0412123",
  "1131412",
  "3223110",
  "0122011",
  "0211300",
  "0111230",
  "1310102",
  "0021110",
  "2114121",
  "2011114",
  "2211110",
  "0111020",
  "0111334",
  "2111324",
  "0223024",
  "4010111",
  "0211120",
  "4212311",
  "0212210",
  "0212102",
  "2121012",
  "4102110",
  "0333202",
  "0201230",
  "3411300",
  "1111222",
  "0224100",
  "4411420",
  "0032323",
  "0101112",
  "2112212",
  "2112110",
  "2021010",
  "0300123",
  "1021010",
  "0121022",
  "0311240",
  "2112112",
  "2121110",
  "2231110",
  "0243210",
  "31",
] as const;
const SAMPLE_GITHUB_FIRST_DATE = "2025-11-23";
const SAMPLE_GITHUB_TOTAL = 1045;

/**
 * The stored snapshot calendar of the sample (the `GithubCalendar` shape of the `github_snapshot.calendar` column):
 * every day's count is the lowest of its level's bucket (0, 1–3, 4–6, 7–9, 10+, OD-265), then the remainder up to the
 * drawn total is added day by day within each bucket. A fictional calendar; nothing is fetched.
 */
export function sampleGithubCalendar() {
  const bucketMin = [0, 1, 4, 7, 10];
  const bucketMax = [0, 3, 6, 9, Number.POSITIVE_INFINITY];
  const first = Date.parse(`${SAMPLE_GITHUB_FIRST_DATE}T00:00:00Z`);
  const levels = SAMPLE_GITHUB_LEVEL_COLUMNS.map((column) => column.split("").map(Number));
  const counts = levels.map((column) => column.map((level) => bucketMin[level]!));
  let remaining = SAMPLE_GITHUB_TOTAL - counts.flat().reduce((a, b) => a + b, 0);
  for (const [c, column] of levels.entries()) {
    for (const [d, level] of column.entries()) {
      const room = Math.min(bucketMax[level]! - counts[c]![d]!, remaining);
      counts[c]![d]! += room;
      remaining -= room;
    }
  }
  let day = 0;
  return {
    username: SAMPLE_GITHUB_USERNAME,
    total: SAMPLE_GITHUB_TOTAL,
    weeks: levels.map((column, c) => ({
      days: column.map((level, d) => ({
        date: new Date(first + 86_400_000 * day++).toISOString().slice(0, 10),
        count: counts[c]![d]!,
        level: level as 0 | 1 | 2 | 3 | 4,
      })),
    })),
  };
}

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
 * Inserts the sample contact settings row when there is none and sets the sample contact email when none is set (the
 * layout's `contact` entry gets its sample title and intro in `seedSampleSections`). Idempotent: an owner-set or
 * test-set value is never overwritten. A database without the contact settings table is skipped with a warning.
 */
async function seedSampleContact(db: Db): Promise<void> {
  try {
    await db.select({ id: contactSettings.id }).from(contactSettings).limit(1);
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    console.warn(
      "sample contact skipped: the contact settings table is missing (run the migrations)",
    );
    return;
  }
  const { pageBody, topics, quickReplies, ...rest } = SAMPLE_CONTACT_SETTINGS;
  const now = new Date();
  await db
    .insert(contactSettings)
    .values({
      id: 1,
      ...rest,
      topics: [...topics],
      quickReplies: [...quickReplies],
      pageBody: structuredClone(pageBody),
      pageBodyText: toPlainText(pageBody, RICH_TEXT_MAX_CHARS),
      pageContentUpdatedAt: now,
      version: 1,
    })
    .onConflictDoNothing();
  await db
    .update(siteSettings)
    .set({ contactEmail: SAMPLE_CONTACT_EMAIL })
    .where(and(eq(siteSettings.id, 1), isNull(siteSettings.contactEmail)));
}

/**
 * Sets the sample GitHub username when none is set and stores the drawn calendar as its snapshot (GHB-090), so the
 * sample home shows the GitHub section and the hero's third stat without any request to GitHub. Idempotent: an
 * owner-set or test-set username is never overwritten, and a snapshot is written only for the sample handle (one left
 * from another handle is replaced, as a username change would delete it, GHB-007). A database without migration
 * `0018` is skipped with a warning, so the rest of the sample seed still runs.
 */
async function seedSampleGithub(db: Db): Promise<void> {
  try {
    await db.select({ id: githubSnapshot.id }).from(githubSnapshot).limit(1);
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    console.warn(
      "sample GitHub skipped: the github_snapshot table is missing (run the migrations)",
    );
    return;
  }
  await db
    .update(siteSettings)
    .set({ githubUsername: SAMPLE_GITHUB_USERNAME })
    .where(and(eq(siteSettings.id, 1), isNull(siteSettings.githubUsername)));
  const [settings] = await db
    .select({ username: siteSettings.githubUsername })
    .from(siteSettings)
    .where(eq(siteSettings.id, 1));
  if (settings?.username !== SAMPLE_GITHUB_USERNAME) return;
  const calendar = sampleGithubCalendar();
  const now = new Date();
  const row = {
    username: SAMPLE_GITHUB_USERNAME,
    calendar,
    total: calendar.total,
    fetchedAt: now,
    lastAttemptAt: now,
    lastErrorCode: null,
    lastErrorAt: null,
    rateLimitResetAt: null,
  };
  await db
    .insert(githubSnapshot)
    .values({ id: 1, ...row })
    .onConflictDoUpdate({
      target: githubSnapshot.id,
      set: row,
      where: ne(githubSnapshot.username, SAMPLE_GITHUB_USERNAME),
    });
}

/** The sample title and intro each layout entry gets (TEC-060, TST-060, MSG-070, GHB-060), by section type. */
const SAMPLE_SECTION_TEXTS = {
  github: SAMPLE_GITHUB_SECTION,
  stack: SAMPLE_TECH_STACK_SECTION,
  testimonials: SAMPLE_TESTIMONIALS_SECTION,
  contact: SAMPLE_CONTACT_SECTION,
} as const;

/**
 * Inserts the sample posts (published, the first pinned) and the sample draft into an empty `blog_post` table.
 * Idempotent. A database without migration `0014` is skipped with a warning, so the rest of the sample seed still
 * runs.
 */
async function seedSampleBlog(db: Db): Promise<void> {
  let existing: { id: string }[];
  try {
    existing = await db.select({ id: blogPost.id }).from(blogPost).limit(1);
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    console.warn("sample blog skipped: the blog_post table is missing (run the migrations)");
    return;
  }
  if (existing.length > 0) return;
  const stats = (body: RichTextDoc) => {
    const bodyText = toPlainText(body, 100_000);
    return { bodyText, wordCount: countWords(bodyText) };
  };
  /** The snapshot alone: no sample-only fields. */
  const snapshotOf = (value: BlogPostSnapshotRow & { minutes: number; publishedAt?: string }) => {
    const copy: Partial<typeof value> = structuredClone(value);
    delete copy.minutes;
    delete copy.publishedAt;
    return copy as BlogPostSnapshotRow;
  };
  const draft = snapshotOf(SAMPLE_BLOG_DRAFT);
  await db.insert(blogPost).values([
    ...SAMPLE_BLOG_POSTS.map((sample) => {
      const post: Partial<BlogPostSnapshotRow> = snapshotOf(sample);
      delete post.publishDate;
      return {
        ...(post as Omit<BlogPostSnapshotRow, "publishDate">),
        ...stats(sample.body),
        status: "published" as const,
        publishedAt: new Date(sample.publishedAt),
        firstPublishedAt: new Date(sample.publishedAt),
      };
    }),
    {
      slug: draft.slug,
      status: "draft" as const,
      body: { type: "doc" as const, content: [{ type: "paragraph" as const }] },
      draft: { ...draft, wordCount: stats(draft.body).wordCount },
      draftUpdatedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
    },
  ]);
}

/**
 * Gives the layout's `github`, `stack`, `testimonials` and `contact` entries their sample title and intro when an entry
 * has neither (GHB-060, TEC-060, TST-060, MSG-070) and its `blog` entry the sample intro and `/blog` lead when it has neither (OD-206), so an
 * owner-set or test-set value is never overwritten. A layout stored before the `testimonials` or `contact` type
 * existed gets the entry appended (visible, last), as the layout read does (TST-026, MSG-041). One layout write (the version moves by one at
 * most). Idempotent; does nothing without a layout row (the default seed creates it).
 */
async function seedSampleSections(db: Db): Promise<void> {
  const [layout] = await db.select().from(homepageLayout).where(eq(homepageLayout.id, 1));
  if (!layout) return;
  type Entry = (typeof layout.sections)[number];
  // Types a layout stored before their slice lacks, appended visible in the default order (TST-026, MSG-041, SEC-004).
  const missing = (["testimonials", "contact"] as const).filter(
    (type) => !layout.sections.some((section) => section.type === type),
  );
  const sections: Entry[] = [
    ...layout.sections,
    ...missing.map((type) => ({ type, visible: true })),
  ];
  const sampleText = (section: Entry) => {
    if (section.type === "blog") {
      return section.intro === undefined && section.listIntro === undefined
        ? SAMPLE_BLOG_SECTION
        : null;
    }
    return section.type in SAMPLE_SECTION_TEXTS &&
      section.title === undefined &&
      section.intro === undefined
      ? SAMPLE_SECTION_TEXTS[section.type as keyof typeof SAMPLE_SECTION_TEXTS]
      : null;
  };
  if (!sections.some(sampleText)) return;
  await db
    .update(homepageLayout)
    .set({
      sections: sections.map((section) => ({ ...section, ...sampleText(section) })),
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
  // After the tech stack, so a database without the blog tables still gets everything else.
  await seedSampleBlog(db);
  // After the blog, so a database without the testimonials table still gets everything else.
  await seedSampleTestimonials(db);
  // Before the section texts; a database without the contact settings table still gets everything else.
  await seedSampleContact(db);
  // The sample GitHub handle and drawn calendar; a database without the github_snapshot table gets everything else.
  await seedSampleGithub(db);
  // The sample GitHub, Tech stack, Testimonials, Let's Talk and Blog section titles and intros on the homepage layout.
  await seedSampleSections(db);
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
