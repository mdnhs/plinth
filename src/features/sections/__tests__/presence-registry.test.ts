import { afterEach, describe, expect, it, vi } from "vitest";
import type { HomepageLayout, SectionConfig, SectionType } from "../schemas/sections";

vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: () => {}, revalidateTag: () => {} }));

const { clearSectionPresenceForTests, getRenderedSections, registerSectionPresence } =
  await import("../server/presence-registry");

const layout = (sections: SectionConfig[]): HomepageLayout => ({
  sections,
  version: 1,
  updatedAt: null,
});
const all: SectionType[] = ["experience", "github", "projects", "stack", "education", "blog"];
const shown = (order: SectionType[] = all) =>
  layout(order.map((type) => ({ type, visible: true })));
const present = () => Promise.resolve(true);

const abort = () =>
  Object.assign(new Error('"use cache" called after prerender ended'), {
    digest: "HANGING_PROMISE_REJECTION",
  });

afterEach(() => {
  clearSectionPresenceForTests();
  vi.restoreAllMocks();
});

describe("sections presence registry", () => {
  it("[PGS-063] lists the present sections in homepage layout order with their navbar labels", async () => {
    for (const type of all) registerSectionPresence(type, present);
    const order: SectionType[] = ["education", "stack", "experience", "blog", "projects", "github"];
    expect(await getRenderedSections({ readLayout: async () => shown(order) })).toEqual([
      { id: "education", label: "Education" },
      { id: "stack", label: "Stack" },
      { id: "experience", label: "Experience" },
      { id: "blog", label: "Blog" },
      { id: "projects", label: "Projects" },
      { id: "github", label: "GitHub" },
    ]);
  });

  it("[PGS-063] leaves out a section the layout hides without asking its provider", async () => {
    const experience = vi.fn(present);
    registerSectionPresence("experience", experience);
    registerSectionPresence("projects", present);
    const hidden = layout([
      { type: "experience", visible: false },
      { type: "projects", visible: true },
    ]);
    expect(await getRenderedSections({ readLayout: async () => hidden })).toEqual([
      { id: "projects", label: "Projects" },
    ]);
    expect(experience).not.toHaveBeenCalled();
  });

  it("[PGS-063] leaves out a section whose provider reports no content", async () => {
    registerSectionPresence("experience", async () => false);
    registerSectionPresence("education", present);
    expect(await getRenderedSections({ readLayout: async () => shown() })).toEqual([
      { id: "education", label: "Education" },
    ]);
  });

  it("[PGS-063] leaves out a section without a registered provider (its slice renders nothing yet)", async () => {
    registerSectionPresence("projects", present);
    expect(await getRenderedSections({ readLayout: async () => shown() })).toEqual([
      { id: "projects", label: "Projects" },
    ]);
  });

  it("[PGS-063] a failing provider counts as absent and is logged; the others still show", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = new Error("db down");
    registerSectionPresence("experience", () => Promise.reject(failure));
    registerSectionPresence("education", present);
    expect(await getRenderedSections({ readLayout: async () => shown() })).toEqual([
      { id: "education", label: "Education" },
    ]);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("experience"), failure);
  });

  it("[PGS-063] a Next prerender abort in a provider propagates and is not logged", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    registerSectionPresence("experience", () => Promise.reject(abort()));
    registerSectionPresence("education", present);
    await expect(getRenderedSections({ readLayout: async () => shown() })).rejects.toMatchObject({
      digest: "HANGING_PROMISE_REJECTION",
    });
    expect(log).not.toHaveBeenCalled();
  });

  it("[PGS-063] registering a type again replaces its provider", async () => {
    registerSectionPresence("experience", present);
    registerSectionPresence("experience", async () => false);
    expect(await getRenderedSections({ readLayout: async () => shown() })).toEqual([]);
  });
});
