// The admin Messages fixture (plan "Figma fixtures"; Figma `95:2307`): the four drawn senders ("Sample sender A".."D",
// `example.com` addresses, the drawn first lines and topics Job, Freelance, Other, Event; A and B unread) plus three
// older done messages, so the counts read New 2 / Done 5 / All 7. The browser clock is frozen at FROZEN_NOW (UTC) so
// the list times render as drawn: "10:24", "Yesterday", "Mon", "Nov 14". Each id is chosen so `senderTint` gives the
// drawn avatar fill (A brand, B blue, C muted, D warning). No real person is named.
import { senderTint, type SenderTint } from "../../../src/features/messages/lib/format";
import type { MessageSource, MessageStatus } from "../../../src/server/db/schema";

/** Thursday 26 November 2026, 12:00 UTC. */
export const FROZEN_NOW = new Date("2026-11-26T12:00:00.000Z");
export const FIXTURE_TIME_ZONE = "UTC";

/** The first deterministic v4-shaped uuid after `seed` whose tint is `tint`. */
export function idWithTint(tint: SenderTint, seed: number): string {
  for (let n = seed; ; n += 1) {
    const id = `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
    if (senderTint(id) === tint) return id;
  }
}

export type FixtureMessage = {
  id: string;
  name: string;
  email: string;
  body: string;
  topic: string | null;
  status: MessageStatus;
  unread: boolean;
  source: MessageSource;
  createdAt: Date;
};

const at = (iso: string) => new Date(iso);

export const ADMIN_MESSAGES: FixtureMessage[] = [
  {
    id: idWithTint("brand", 0xa000),
    name: "Sample sender A",
    email: "sender.a@example.com",
    body: "A frontend role at your team",
    topic: "Job",
    status: "new",
    unread: true,
    source: "section",
    createdAt: at("2026-11-26T10:24:00.000Z"),
  },
  {
    id: idWithTint("blue", 0xb000),
    name: "Sample sender B",
    email: "sender.b@example.com",
    body: "Freelance Next.js project for a booking site",
    topic: "Freelance",
    status: "new",
    unread: true,
    source: "page",
    createdAt: at("2026-11-25T18:02:00.000Z"),
  },
  {
    id: idWithTint("muted", 0xc000),
    name: "Sample sender C",
    email: "sender.c@example.com",
    body: "Just saying hi — loved the portfolio",
    topic: "Other",
    status: "done",
    unread: false,
    source: "section",
    createdAt: at("2026-11-23T09:15:00.000Z"),
  },
  {
    id: idWithTint("warning", 0xd000),
    name: "Sample sender D",
    email: "sender.d@example.com",
    body: "Speaking at a local React meetup",
    topic: "Event",
    status: "done",
    unread: false,
    source: "section",
    createdAt: at("2026-11-14T16:40:00.000Z"),
  },
  ...(["E", "F", "G"] as const).map((letter, i) => ({
    id: idWithTint("muted", 0xe000 + i * 0x100),
    name: `Sample sender ${letter}`,
    email: `sender.${letter.toLowerCase()}@example.com`,
    // The first one carries a literal "%" for the search case (MSG-057).
    body: i === 0 ? "Budget is 100% flexible" : `An older note number ${i + 1}`,
    topic: null,
    status: "done" as const,
    unread: false,
    source: "section" as const,
    createdAt: at(`2026-11-0${9 - i * 3}T08:00:00.000Z`),
  })),
];

export const [SENDER_A, SENDER_B, SENDER_C, SENDER_D] = ADMIN_MESSAGES as [
  FixtureMessage,
  FixtureMessage,
  FixtureMessage,
  FixtureMessage,
  ...FixtureMessage[],
];

/** The drawn contact settings of the admin frames (`99:3684`, `95:2438`). */
export const ADMIN_CONTACT_SETTINGS = {
  topics: ["Job", "Freelance", "Collaboration", "Speaking", "Just saying hi"],
  quickReplies: ["Thanks, will reply soon", "Let’s schedule a call"],
};
export const ADMIN_CONTACT_EMAIL = "hello@alexrivera.dev";
