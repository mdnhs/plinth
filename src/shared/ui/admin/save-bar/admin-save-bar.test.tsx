import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { axe } from "vitest-axe";
import { AdminSaveBar } from "./admin-save-bar";

describe("AdminSaveBar", () => {
  it("[ADM-035] renders dirty, saving and saved button states cleanly", async () => {
    const { rerender, container } = render(<AdminSaveBar state="dirty" dirtyCount={3} />);
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    expect(screen.getByText("· 3 fields edited")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Discard" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Save draft" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
    expect(await axe(container)).toHaveNoViolations();

    rerender(<AdminSaveBar state="saving" />);
    expect(screen.getByText("Saving…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Discard" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Publishing…" })).toBeDisabled();

    rerender(<AdminSaveBar state="saved" savedDetail="Draft · 2 min ago" />);
    expect(screen.getByText("All changes saved")).toBeInTheDocument();
    expect(screen.getByText("· Draft · 2 min ago")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Discard" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
  });

  it("[ADM-064] disabled (offline) turns off Save draft and Publish but keeps Discard", () => {
    render(<AdminSaveBar state="dirty" dirtyCount={1} disabled />);
    expect(screen.getByRole("button", { name: "Discard" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
  });

  it("[PGS-033] a Save-publishes bar shows one Save changes button, enabled only while dirty", () => {
    const single = { label: "Save changes", busyLabel: "Saving…" };
    const { rerender } = render(<AdminSaveBar state="dirty" dirtyCount={2} single={single} />);
    expect(screen.getByText("· 2 fields edited")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    rerender(<AdminSaveBar state="saved" single={single} />);
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    rerender(<AdminSaveBar state="dirty" dirtyCount={1} single={single} disabled />);
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });
});
