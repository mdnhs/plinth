/** The one registry of cache tags. Later slices add entries here; never write a tag string elsewhere. */
export const cacheTags = {
  siteSettings: "site-settings",
  homepageLayout: "homepage-layout",
  profile: "profile",
  experience: "experience",
  projects: "projects",
  education: "education",
  techStack: "tech-stack",
  pages: "pages",
  blog: "blog",
  testimonials: "testimonials",
  /** Contact settings (Let's Talk, the Contact page); never the messages themselves (MSG-002). */
  contact: "contact",
  /** The cached GitHub contribution snapshot (GHB-008). */
  github: "github",
} as const;

/** Per-record tag, e.g. `tagFor("project", id)` gives `project:<id>`. */
export function tagFor(kind: string, id: string): string {
  return `${kind}:${id}`;
}
