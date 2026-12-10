import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { GithubSection } from "../components/public/github-section";
import { RetryButton } from "../components/public/retry-button";
import { normaliseCalendar } from "../lib/calendar";
import { heatmapColumns, monthLabelPositions } from "../lib/heatmap";
import type { GithubHomeView } from "../server/home";
import { getGithubSectionView } from "../server/section";
import {
  FIGMA_FIRST_DATE,
  FIGMA_LEVEL_COLUMNS,
  FIGMA_LOGIN,
  FIGMA_MONTH_LABELS,
  FIGMA_TOTAL,
  calendarResponse,
  figmaResponse,
  uniformDays,
} from "./support/figma-calendar";

type Shown = Exclude<GithubHomeView, { state: "absent" }>;
const PROFILE = `https://github.com/${FIGMA_LOGIN}`;
const TITLE = "GitHub Contributions";
const INTRO = "Day-to-day commits across work and side projects.";

function ready(response: unknown = figmaResponse()): Shown {
  const calendar = normaliseCalendar(response, FIGMA_LOGIN);
  return {
    state: "ready",
    username: FIGMA_LOGIN,
    profileUrl: PROFILE,
    calendar,
    total: calendar.total,
    fetchedAt: "2026-11-23T10:00:00.000Z",
  };
}
const pending: Shown = { state: "pending", username: FIGMA_LOGIN, profileUrl: PROFILE };
const failed: Shown = { state: "error", username: FIGMA_LOGIN, profileUrl: PROFILE };

const renderSection = (view: Shown, intro: string | undefined = INTRO) =>
  render(<GithubSection view={view} title={TITLE} intro={intro} />);
const slot = (c: HTMLElement, name: string) =>
  c.querySelector<HTMLElement>(`[data-slot="${name}"]`);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GithubSection (public)", () => {
  it("[GHB-060] section#github with the layout title, the suffix '· @<username>' and the intro", () => {
    const { container } = renderSection(ready());
    const section = container.querySelector("section#github")!;
    expect(section.getAttribute("aria-labelledby")).toBe("github-title");
    expect(section.className).toContain("scroll-mt-14");
    const header = slot(container, "section-header")!;
    expect(within(header).getByRole("heading", { level: 2 })).toHaveTextContent(TITLE);
    expect(header).toHaveTextContent(`· @${FIGMA_LOGIN}`);
    expect(header).toHaveTextContent(INTRO);
  });

  it("[GHB-061] the view model is 53 columns of 7 slots with the drawn levels, partial last week empty below", () => {
    const view = ready() as Extract<Shown, { state: "ready" }>;
    const columns = heatmapColumns(view.calendar.weeks);
    expect(columns).toHaveLength(53);
    for (const column of columns) expect(column).toHaveLength(7);
    const levels = columns.map((column) =>
      column.map((day) => (day ? String(day.level) : "")).join(""),
    );
    expect(levels).toEqual([...FIGMA_LEVEL_COLUMNS]);
    expect(columns[0]![0]!.date).toBe(FIGMA_FIRST_DATE);
    expect(columns[52]!.slice(2)).toEqual([null, null, null, null, null]);
  });

  it("[GHB-061] a partial first week keeps its top slots empty and fewer weeks pad on the left", () => {
    // Wednesday 2026-01-07 .. Saturday 2026-01-17: a first week from Wednesday, then one full week.
    const view = ready(calendarResponse(uniformDays("2026-01-07", 11, 2), 22));
    const columns = heatmapColumns((view as Extract<Shown, { state: "ready" }>).calendar.weeks);
    expect(columns).toHaveLength(53);
    expect(columns.slice(0, 51).every((c) => c.every((d) => d === null))).toBe(true);
    expect(columns[51]!.map((d) => d?.date ?? null)).toEqual([
      null,
      null,
      null,
      "2026-01-07",
      "2026-01-08",
      "2026-01-09",
      "2026-01-10",
    ]);
    expect(columns[52]!.every((d) => d !== null)).toBe(true);
  });

  it("[GHB-061] renders every drawn cell with its level fill, the footer line and the legend Less L0..L4 More", () => {
    const { container } = renderSection(ready());
    const cells = container.querySelectorAll<HTMLElement>('[data-slot="heatmap-cell"]');
    expect(cells).toHaveLength(53 * 7);
    const days = [...cells].filter((c) => c.dataset.date);
    expect(days).toHaveLength(366);
    const fill = [
      "bg-muted",
      "bg-chart-heat-1",
      "bg-chart-heat-2",
      "bg-chart-heat-3",
      "bg-chart-heat-4",
    ];
    for (const day of days) {
      const level = Number(day.dataset.level);
      expect(day.className).toContain(fill[level]);
      expect(day.className).toContain("rounded-xs");
    }
    expect(days.map((d) => d.dataset.level).join("")).toBe(FIGMA_LEVEL_COLUMNS.join(""));
    expect(slot(container, "github-total")).toHaveTextContent(
      `${FIGMA_TOTAL} contributions in the last year`,
    );
    const legend = slot(container, "heatmap-legend")!;
    expect(legend).toHaveTextContent(/^Less\s*More$/);
    expect(
      [...legend.querySelectorAll<HTMLElement>('[data-slot="heatmap-swatch"]')].map(
        (s) => s.dataset.level,
      ),
    ).toEqual(["0", "1", "2", "3", "4"]);
  });

  it("[GHB-061] one contribution reads in the singular", () => {
    const days = uniformDays("2026-01-04", 7, 0);
    days[3]!.count = 1;
    const { container } = renderSection(ready(calendarResponse(days, 1)));
    expect(slot(container, "github-total")).toHaveTextContent(/^1 contribution in the last year$/);
  });

  it("[GHB-062] the month labels sit at the drawn x of 34:239..34:250", () => {
    const view = ready() as Extract<Shown, { state: "ready" }>;
    expect(monthLabelPositions(view.calendar.weeks)).toEqual(
      FIGMA_MONTH_LABELS.map(({ label, x }) => ({ label, x })),
    );
    const { container } = renderSection(view);
    const labels = [...container.querySelectorAll<HTMLElement>('[data-slot="month-label"]')];
    expect(labels.map((l) => [l.textContent, l.style.left])).toEqual(
      FIGMA_MONTH_LABELS.map(({ label, x }) => [label, `${x}px`]),
    );
  });

  it("[GHB-063] a figure whose grid is one img named by the total; cells aria-hidden with date and level, no tooltip", async () => {
    const { container } = renderSection(ready());
    const figure = container.querySelector("figure")!;
    expect(figure).toBeInTheDocument();
    const grid = within(figure).getByRole("img");
    expect(grid).toHaveAccessibleName(`${FIGMA_TOTAL} contributions in the last year on GitHub`);
    for (const cell of grid.querySelectorAll('[data-slot="heatmap-cell"]')) {
      expect(cell.getAttribute("aria-hidden")).toBe("true");
      expect(cell.hasAttribute("title")).toBe(false);
    }
    expect(figure.querySelector("figcaption")).toHaveTextContent(
      `${FIGMA_TOTAL} contributions in the last year`,
    );
    const scroller = within(figure).getByRole("region", {
      name: "Contribution calendar, scroll for earlier weeks",
    });
    expect(scroller.tabIndex).toBe(0);
    expect(container.querySelector("[title]")).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[GHB-064] the calendar scroller keeps native wheel and trackpad scrolling under Lenis (data-lenis-prevent)", () => {
    const { container } = renderSection(ready());
    const scroller = slot(container, "github-scroller");
    expect(scroller).toHaveAttribute("data-lenis-prevent");
    expect(scroller).toHaveAttribute("role", "region");
  });

  it("[GHB-065] pending renders the loading frame: muted cells, two bars, no numbers and no legend", () => {
    const { container } = renderSection(pending);
    const card = slot(container, "github-loading")!;
    expect(card.getAttribute("aria-busy")).toBe("true");
    const cells = card.querySelectorAll<HTMLElement>('[data-slot="skeleton-cell"]');
    expect(cells).toHaveLength(53 * 7);
    for (const cell of cells) expect(cell.className).toContain("bg-muted");
    expect(card.querySelectorAll('[data-slot="skeleton-bar"]')).toHaveLength(2);
    // The only text is the visually hidden status: no counts, no legend values.
    expect(card.textContent).toBe("Loading contributions");
    expect(container.querySelector("figure")).toBeNull();
    expect(slot(container, "heatmap-legend")).toBeNull();
    expect(slot(container, "github-error")).toBeNull();
  });

  it("[GHB-065] the loading card announces itself politely to assistive tech; the skeleton stays hidden", async () => {
    const { container } = renderSection(pending);
    const status = screen.getByRole("status");
    expect(status).toBe(slot(container, "github-loading"));
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(within(status).getByText("Loading contributions")).toHaveClass("sr-only");
    expect(slot(container, "heatmap-skeleton")).toHaveAttribute("aria-hidden", "true");
    expect(slot(container, "github-footer")).toHaveAttribute("aria-hidden", "true");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[GHB-066] error renders the drawn copy, Retry and View on GitHub to the profile in a new tab", () => {
    const { container } = renderSection(failed);
    const card = slot(container, "github-error")!;
    expect(within(card).getByRole("heading", { level: 3 })).toHaveTextContent(
      "Couldn't load contributions right now",
    );
    expect(card).toHaveTextContent("GitHub may be rate-limiting requests. Try again in a moment.");
    expect(within(card).getByRole("button", { name: "Retry" })).toBeInTheDocument();
    const link = within(card).getByRole("link", { name: "View on GitHub" });
    expect(link).toHaveAttribute("href", `https://github.com/${FIGMA_LOGIN}`);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(container.querySelector("figure")).toBeNull();
  });

  it("[GHB-066] Retry posts an empty request to the public refresh route, shows its loading state, then reloads", async () => {
    let answer: (value: Response) => void = () => {};
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
    vi.stubGlobal("fetch", fetchMock);
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    render(<RetryButton />);
    const button = screen.getByRole("button", { name: "Retry" });
    fireEvent.click(button);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/github/refresh", {
      method: "POST",
      credentials: "same-origin",
    });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    answer(new Response(JSON.stringify({ state: "error" }), { status: 200 }));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it("[GHB-066] Retry reloads after a refused or failed request too", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("offline"))),
    );
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    render(<RetryButton />);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it("[GHB-003] the page's read renders a rejected getGithubHome as absent but rethrows Next's digest errors", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      getGithubSectionView(() => Promise.reject(new Error("connection reset"))),
    ).resolves.toEqual({ state: "absent" });
    expect(error).toHaveBeenCalledWith("github section read failed, treated as absent");
    const control = Object.assign(new Error("Dynamic server usage"), {
      digest: "DYNAMIC_SERVER_USAGE",
    });
    await expect(getGithubSectionView(() => Promise.reject(control))).rejects.toBe(control);
    await expect(getGithubSectionView(async () => pending)).resolves.toBe(pending);
    error.mockRestore();
  });

  it("[GHB-067] an empty account shows every cell at L0 and '0 contributions in the last year'", () => {
    const zero = ready(calendarResponse(uniformDays("2025-11-23", 366, 0), 0));
    const { container } = renderSection(zero);
    const days = [
      ...container.querySelectorAll<HTMLElement>('[data-slot="heatmap-cell"][data-date]'),
    ];
    expect(days).toHaveLength(366);
    for (const day of days) {
      expect(day.dataset.level).toBe("0");
      expect(day.className).toContain("bg-muted");
    }
    expect(slot(container, "github-total")).toHaveTextContent(/^0 contributions in the last year$/);
    expect(screen.getByRole("img")).toHaveAccessibleName(
      "0 contributions in the last year on GitHub",
    );
  });
});
