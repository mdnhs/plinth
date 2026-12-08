import { beforeEach, describe, expect, it, vi } from "vitest";

const getContactPage = vi.fn();
const buildMetadata = vi.fn();

vi.mock("@/features/messages", () => ({
  CONTACT_PAGE_FALLBACK_TITLE: "Let’s talk",
  ContactPage: () => null,
  getContactPage: () => getContactPage(),
  hasLetsTalkContent: (content: { email: string | null }) => Boolean(content.email),
}));
vi.mock("@/features/profile", () => ({
  getPublishedProfile: vi.fn(),
  HomeTopBar: () => null,
  toNavbarProfile: vi.fn(),
}));
vi.mock("@/features/seo", () => ({ buildMetadata: (input: unknown) => buildMetadata(input) }));

const { generateMetadata } = await import("./page");

const page = (overrides: Record<string, unknown> = {}) => ({
  visible: true,
  title: "Let’s talk",
  intro: "Tell me about your project.",
  body: null,
  bodyText: "",
  metaTitle: null,
  metaDescription: null,
  indexed: true,
  contentUpdatedAt: null,
  content: { email: "owner@example.test" },
  ...overrides,
});

describe("Contact page metadata", () => {
  beforeEach(() => {
    getContactPage.mockReset();
    buildMetadata.mockReset();
    buildMetadata.mockImplementation(async (input: { title: string }) => ({
      title: input.title,
      alternates: { canonical: "/contact" },
    }));
  });

  it("[MSG-082] an indexed page uses the meta title or title and the description or intro, with no robots rule", async () => {
    getContactPage.mockResolvedValue(page({ metaDescription: "Write to me." }));
    const metadata = await generateMetadata();
    expect(buildMetadata).toHaveBeenCalledWith({
      path: "/contact",
      title: "Let’s talk",
      description: "Write to me.",
    });
    expect(metadata).toEqual({ title: "Let’s talk", alternates: { canonical: "/contact" } });
  });

  it("[MSG-082] the page's own noindex asks for no index but keeps follow", async () => {
    getContactPage.mockResolvedValue(page({ indexed: false, metaTitle: "Contact" }));
    const metadata = await generateMetadata();
    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(metadata.title).toBe("Contact");
  });

  it("[MSG-082] the site-wide indexing switch off keeps buildMetadata's noindex, nofollow even when the page is not indexed", async () => {
    buildMetadata.mockImplementation(async () => ({ robots: { index: false, follow: false } }));
    getContactPage.mockResolvedValue(page({ indexed: false }));
    expect((await generateMetadata()).robots).toEqual({ index: false, follow: false });
    getContactPage.mockResolvedValue(page({ indexed: true }));
    expect((await generateMetadata()).robots).toEqual({ index: false, follow: false });
  });

  it("[MSG-082] a hidden or empty page has no metadata of its own", async () => {
    getContactPage.mockResolvedValue(page({ visible: false }));
    expect(await generateMetadata()).toEqual({});
    getContactPage.mockResolvedValue(page({ content: { email: null } }));
    expect(await generateMetadata()).toEqual({});
  });
});
