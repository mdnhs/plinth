// The public Let's Talk fixture (plan "Figma fixtures"; Figma `2019:2557`, `2022:2913`): the drawn Direct inbox
// (hello@alexrivera.dev, "Usually replies within 24 hours", "Book a 15-min call" on a `.test` URL), the drawn Connect
// row (GitHub and LinkedIn @alexrivera, Facebook @your-handle, Website alexrivera.dev) and the drawn Contact page
// (title, intro and the "Good to know" body from the sample seed). No real person is named.
import {
  SAMPLE_CONTACT_EMAIL,
  SAMPLE_CONTACT_SECTION,
  SAMPLE_CONTACT_SETTINGS,
} from "../../../src/server/db/seed-sample";

export const PUBLIC_CONTACT_EMAIL = SAMPLE_CONTACT_EMAIL;
export const PUBLIC_CONTACT_SECTION = SAMPLE_CONTACT_SECTION;
export const PUBLIC_CONTACT_SETTINGS = SAMPLE_CONTACT_SETTINGS;

/** The drawn Connect links, in order (`2019:2588`). */
export const PUBLIC_SOCIALS = [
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
    url: "https://facebook.com/your-handle",
    enabled: true,
  },
  { id: "social-website", platform: "website", url: "https://alexrivera.dev", enabled: true },
] as const;

export const PUBLIC_HANDLES = ["@alexrivera", "@alexrivera", "@your-handle", "alexrivera.dev"];

/** A long address that has to wrap (MSG-071, OD-258). */
export const LONG_EMAIL =
  "a-very-long-mailbox-name-for-wrapping@an-extremely-long-example-domain.test";

/** A visitor's answers (fictional). */
export const VISITOR = {
  name: "  Sample Visitor  ",
  email: "  Visitor@Example.com ",
  body: "Hello!\nA freelance project for a booking site.",
};
