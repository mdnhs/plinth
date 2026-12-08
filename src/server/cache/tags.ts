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
} as const;

/** Per-record tag, e.g. `tagFor("project", id)` gives `project:<id>`. */
export function tagFor(kind: string, id: string): string {
  return `${kind}:${id}`;
}
