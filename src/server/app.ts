import { Hono } from "hono";
import {
  adminAccountRoutes,
  adminMe,
  adminSecurityRoutes,
  adminSessionRoutes,
  authRoutes,
  getAuth,
  requireOwner,
  type AccountDeps,
  type Auth,
  type SecurityDeps,
} from "@/features/auth";
// Importing the feature also registers its upload key reference source (EXP-005) and its slice hooks (EXP-076..079).
import {
  adminExperienceRoutes,
  publicExperienceRoutes,
  type ExperienceDeps,
} from "@/features/experience";
// Importing the feature also registers the `projects` upload key reference source, which every media cleanup
// requires (PRJ-013), and its slice hooks (PRJ-077..PRJ-081).
import { adminProjectRoutes, publicProjectRoutes, type ProjectDeps } from "@/features/projects";
// Importing the feature also registers the `education` upload key reference source, which every media cleanup
// requires (EDU-013), and its slice hooks (EDU-076, EDU-077).
import {
  adminEducationRoutes,
  publicEducationRoutes,
  type EducationDeps,
} from "@/features/education";
// Importing the feature also registers the `tech-stack` upload key reference source, which every media cleanup
// requires (TEC-015), and its slice hooks (TEC-076, TEC-077).
import {
  adminTechStackRoutes,
  publicTechStackRoutes,
  type TechStackDeps,
} from "@/features/tech-stack";
// Importing the feature also registers the `pages` upload key reference source, which every media cleanup requires
// (PGS-007), and its sitemap, SEO card and SEO rule hooks (PGS-100..PGS-102).
import {
  adminPagesRoutes,
  publicFooterRoutes,
  publicPagesRoutes,
  type PagesDeps,
} from "@/features/pages";
// Importing the feature also registers the `blog` upload key reference source, which every media cleanup requires
// (BLG-015), and its slice hooks (BLG-077..BLG-080).
import { adminBlogRoutes, publicBlogRoutes, type BlogDeps } from "@/features/blog";
// Importing the feature also registers the `testimonials` upload key reference source, which every media cleanup
// requires (TST-013), and its slice hooks (TST-076, TST-077).
import {
  adminTestimonialRoutes,
  publicTestimonialRoutes,
  type TestimonialDeps,
} from "@/features/testimonials";
// Importing the feature also registers its slice hooks: the unread nav badge, the Sections summary, the sitemap entry
// and the Overview source (MSG-059, MSG-082, MSG-085, MSG-087).
import {
  adminContactSettingsRoutes,
  adminMessageRoutes,
  messagesAdminNoStore,
  publicContactRoutes,
  type MessagesDeps,
} from "@/features/messages";
// Importing the feature also registers its slice hooks: the section presence, the Sections summary and the hero
// proof stat (GHB-046, GHB-080).
import {
  adminGithubRoutes,
  cronGithubRoutes,
  publicGithubRoutes,
  type GithubDeps,
} from "@/features/github";
import { adminSectionsRoutes, type SectionsDeps } from "@/features/sections";
import { adminProfileRoutes, publicProfileRoutes, type ProfileDeps } from "@/features/profile";
import { adminSeoRoutes, type SeoDeps } from "@/features/seo";
import {
  adminSettingsRoutes,
  publicSettingsRoutes,
  writeStorageCheck,
  type SettingsDeps,
} from "@/features/site-settings";
import { adminStorageRoutes, type StorageDeps } from "@/features/storage";
import { getDb } from "./db/client";
import { checkDb } from "./db/health";
import {
  errorHandler,
  memoryRateLimit,
  notFoundHandler,
  requestId,
  type AppEnv,
} from "./middleware";

type AppDeps = {
  /** Better Auth instance resolver; tests pass one bound to the test database. Resolved per request. */
  auth?: () => Auth;
  /** Site settings collaborators (database, key source, public read); tests bind them to the test database. */
  settings?: SettingsDeps;
  /** Homepage layout collaborators; tests bind them to the test database. */
  sections?: SectionsDeps;
  /** Profile & Hero collaborators; tests bind them to the test database / fake storage. */
  profile?: ProfileDeps;
  /** Account & session routes collaborators. */
  account?: AccountDeps;
  /** Second-factor routes collaborators (rate limiter). */
  security?: SecurityDeps;
  /** SEO dashboard & audit check collaborators. */
  seo?: SeoDeps;
  /** Storage collaborators (driver, rate limit); tests pass fakes. */
  storage?: StorageDeps;
  /** Experience collaborators; tests bind them to the test database / fake storage. */
  experience?: ExperienceDeps;
  /** Projects collaborators; tests bind them to the test database / fake storage. */
  projects?: ProjectDeps;
  /** Education collaborators; tests bind them to the test database / fake storage. */
  education?: EducationDeps;
  /** Tech stack collaborators; tests bind them to the test database / fake storage. */
  techStack?: TechStackDeps;
  /** Pages and footer collaborators; tests bind them to the test database / fake storage. */
  pages?: PagesDeps;
  /** Blog collaborators; tests bind them to the test database / fake storage / a clock. */
  blog?: BlogDeps;
  /** Testimonials collaborators; tests bind them to the test database / fake storage. */
  testimonials?: TestimonialDeps;
  /** Messages and contact collaborators; tests bind them to fakes or the test database. */
  messages?: MessagesDeps;
  /** GitHub collaborators; tests bind them to the test database and an injected `fetch` (never the network). */
  github?: GithubDeps;
};

/** Every `/api/*` route lives here (mounted by the Next.js route handler). */
export function createApp({
  auth = getAuth,
  settings = {},
  sections = {},
  profile = {},
  account = {},
  security = {},
  seo = {},
  storage = {},
  experience = {},
  projects = {},
  education = {},
  techStack = {},
  pages = {},
  blog = {},
  testimonials = {},
  messages = {},
  github = {},
}: AppDeps = {}) {
  const wiredStorage: StorageDeps = {
    ...storage,
    recordTestResult:
      storage.recordTestResult ??
      (async (res) => {
        try {
          const db = settings.db?.() ?? getDb();
          await writeStorageCheck(db, res.ok, res.ok ? null : res.reason);
        } catch {
          // Pure unit tests may call storage /test with a fake driver and no database.
        }
      }),
  };

  return (
    new Hono<AppEnv>({ strict: false })
      .basePath("/api")
      .use(requestId())
      // Every messages admin answer is private, no-store: the guard's refusals and the limiter's 429 too (MSG-030).
      .use(messagesAdminNoStore())
      .use(memoryRateLimit({ exempt: ["/api/health"] }))
      .get("/health", async (c) => {
        const up = await checkDb();
        return c.json(
          up ? { status: "ok", db: "up" } : { status: "degraded", db: "down" },
          up ? 200 : 503,
        );
      })
      .route("/auth", authRoutes(auth))
      .route("/settings/public", publicSettingsRoutes(settings))
      .route("/profile/public", publicProfileRoutes(profile))
      .route("/experience", publicExperienceRoutes(experience))
      .route("/projects", publicProjectRoutes(projects))
      .route("/education", publicEducationRoutes(education))
      .route("/tech-stack", publicTechStackRoutes(techStack))
      .route("/pages", publicPagesRoutes(pages))
      .route("/footer", publicFooterRoutes(pages))
      .route("/blog", publicBlogRoutes(blog))
      .route("/testimonials", publicTestimonialRoutes(testimonials))
      .route("/contact", publicContactRoutes(messages))
      // The public Retry and the daily cron: no input, no secret, throttled in the service (GHB-034, GHB-035).
      .route("/github", publicGithubRoutes(github))
      .route("/cron/github-refresh", cronGithubRoutes(github))
      // Every /api/admin/* route takes requireOwner (AUTH-007; checked by the route-table test).
      .route("/admin/me", adminMe(auth))
      .route("/admin/profile", adminProfileRoutes(auth, profile))
      .route("/admin/sections", adminSectionsRoutes(auth, sections))
      .route("/admin/settings", adminSettingsRoutes(auth, settings))
      .route("/admin/account", adminAccountRoutes(auth, account))
      .route("/admin/sessions", adminSessionRoutes(auth, account))
      .route("/admin/security", adminSecurityRoutes(auth, security))
      .route("/admin/seo", adminSeoRoutes(auth, seo))
      .route("/admin/storage", adminStorageRoutes(auth, wiredStorage))
      .route("/admin/experience", adminExperienceRoutes(auth, experience))
      .route("/admin/projects", adminProjectRoutes(auth, projects))
      .route("/admin/education", adminEducationRoutes(auth, education))
      .route("/admin/tech-stack", adminTechStackRoutes(auth, techStack))
      .route("/admin/pages", adminPagesRoutes(auth, pages))
      .route("/admin/blog", adminBlogRoutes(auth, blog))
      .route("/admin/testimonials", adminTestimonialRoutes(auth, testimonials))
      .route("/admin/messages", adminMessageRoutes(auth, messages))
      .route("/admin/contact-settings", adminContactSettingsRoutes(auth, messages))
      .route("/admin/github", adminGithubRoutes(auth, github))
      .notFound(notFoundHandler)
      .onError(errorHandler)
  );
}

export const app = createApp();
export type AppType = typeof app;
export { requireOwner };
