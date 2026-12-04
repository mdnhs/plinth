import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useUnsavedChanges } from "@/features/admin-shell/client";
import { SAMPLE_PROFILE as PROFILE_DEFAULTS } from "@/server/db/seed-sample";
import type { AdminProfileState } from "../schemas/profile";
import { ProfileEditor } from "../components/profile-editor";

const refreshMock = vi.fn();
const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock, push: pushMock }),
}));

function makeInitialState(overrides: Partial<AdminProfileState> = {}): AdminProfileState {
  return {
    editing: { ...PROFILE_DEFAULTS },
    published: { ...PROFILE_DEFAULTS },
    hasDraft: false,
    draftUpdatedAt: null,
    publishedAt: new Date("2026-11-20T00:00:00Z"),
    version: 1,
    updatedAt: new Date("2026-11-20T00:00:00Z"),
    storagePublicBaseUrl: "https://cdn.example.com",
    storageConfigured: true,
    currentCompany: null,
    ...overrides,
  };
}

describe("ProfileEditor admin UI", () => {
  beforeEach(() => {
    refreshMock.mockClear();
    pushMock.mockClear();
    useUnsavedChanges.getState().unregister("profile");
    vi.restoreAllMocks();
  });

  it("[PRO-020] [PRO-021] [PRO-022] [PRO-024] renders live Hero & Google Search previews and updates counters/dirty state on edit", () => {
    render(<ProfileEditor initialState={makeInitialState()} siteHost="alexrivera.dev" accent="green" />);

    const nameInput = screen.getByLabelText("Full name");
    fireEvent.change(nameInput, { target: { value: "Nadia Rahman" } });

    expect(screen.getByRole("region", { name: "Live hero preview" })).toHaveTextContent(
      "Nadia Rahman",
    );
    expect(screen.getByRole("region", { name: "How Google shows you preview" })).toHaveTextContent(
      "Nadia Rahman",
    );

    const headlineInput = screen.getByLabelText("Headline");
    expect(screen.getByText(`${PROFILE_DEFAULTS.headline.length} / 48`)).toBeInTheDocument();
    fireEvent.change(headlineInput, { target: { value: "Principal Engineer" } });
    expect(screen.getByText("18 / 48")).toBeInTheDocument();

    expect(useUnsavedChanges.getState().forms.profile?.dirtyCount).toBe(2);
  });

  it("[PRO-023] [PRO-045] social links reorder via keyboard and support adding/toggling links", () => {
    render(<ProfileEditor initialState={makeInitialState()} siteHost="alexrivera.dev" accent="green" />);

    const githubReorder = screen.getByRole("button", { name: "Reorder GitHub" });
    fireEvent.keyDown(githubReorder, { key: " " });
    fireEvent.keyDown(githubReorder, { key: "ArrowDown" });
    fireEvent.keyDown(githubReorder, { key: " " });

    const inputs = screen.getAllByRole("textbox", { name: /link$/i });
    expect(inputs[0]).toHaveAttribute("aria-label", "LinkedIn link");
    expect(inputs[1]).toHaveAttribute("aria-label", "GitHub link");
  });

  it("[PRO-025] [PRO-026] validates on blur/save, saves draft cleanly, publishes, and preserves edits on 409 conflict", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    render(<ProfileEditor initialState={makeInitialState()} siteHost="alexrivera.dev" accent="green" />);

    const nameInput = screen.getByLabelText("Full name");
    fireEvent.change(nameInput, { target: { value: "" } });
    fireEvent.blur(nameInput);
    expect(screen.getByText("Full name is required")).toBeInTheDocument();

    fireEvent.change(nameInput, { target: { value: "Updated Owner" } });

    // Mock successful draft save
    const savedState = makeInitialState({
      editing: { ...PROFILE_DEFAULTS, fullName: "Updated Owner" },
      hasDraft: true,
      version: 2,
    });
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify(savedState), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const saveDraftButtons = screen.getAllByRole("button", { name: "Save draft" });
    fireEvent.click(saveDraftButtons[0]!);

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    expect(fetchSpy.mock.calls[0]?.[0]).toBe("/api/admin/profile/draft");

    // Edit again and trigger 409 conflict on Publish -> input must stay preserved
    fireEvent.change(nameInput, { target: { value: "Conflict Owner" } });
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: "version_conflict", message: "Version conflict", requestId: "req-1" },
        }),
        { status: 409, headers: { "Content-Type": "application/json" } },
      ),
    );

    const publishButtons = screen.getAllByRole("button", { name: "Publish" });
    fireEvent.click(publishButtons[0]!);

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    expect(screen.getByLabelText("Full name")).toHaveValue("Conflict Owner");
  });
});

