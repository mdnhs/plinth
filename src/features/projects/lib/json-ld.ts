import type { PublicProject } from "../schemas/project";

export type ProjectJsonLdInput = {
  /** Absolute canonical URL of the detail page. */
  url: string;
  /** The published profile's author, or null when there is none (the `author` is then left out). */
  author: { name: string; url: string } | null;
};

/**
 * The `CreativeWork` JSON-LD of a detail page (PRJ-076): name, description (meta description or summary, as the page
 * meta), canonical URL, cover image, `dateCreated` the year, `keywords` the stack and `author` the profile Person.
 * Empty values are left out rather than written as empty strings.
 */
export function projectJsonLd(
  project: Pick<PublicProject, "name" | "summary" | "metaDescription" | "cover" | "year" | "stack">,
  input: ProjectJsonLdInput,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: project.name,
    description: project.metaDescription || project.summary,
    url: input.url,
    ...(project.cover ? { image: project.cover.url } : {}),
    dateCreated: String(project.year),
    ...(project.stack.length > 0 ? { keywords: project.stack.join(", ") } : {}),
    ...(input.author
      ? { author: { "@type": "Person", name: input.author.name, url: input.author.url } }
      : {}),
  };
}
