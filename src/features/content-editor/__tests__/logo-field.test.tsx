import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { LogoField } from "../components/logo-field";
import { LogoTile, logoVariantKey } from "../components/logo-tile";

const HELPER = "Square SVG or PNG, at least 128 × 128. Drop a file here or click Replace.";

function setup(props: Partial<ComponentProps<typeof LogoField>> = {}) {
  const onFile = vi.fn();
  const onRemove = vi.fn();
  const utils = render(
    <LogoField
      label="Company logo"
      name="Kestrel Labs"
      logoUrl={null}
      hasLogo={false}
      fileName={null}
      uploading={false}
      disabled={false}
      helper={HELPER}
      error={null}
      testId="experience-logo-row"
      onFile={onFile}
      onRemove={onRemove}
      {...props}
    />,
  );
  return {
    ...utils,
    onFile,
    onRemove,
    row: screen.getByTestId(props.testId ?? "experience-logo-row"),
  };
}

describe("LogoField", () => {
  it("[EXP-035] without a logo it shows the initials, No logo yet, the helper and Replace but no Remove", async () => {
    const { row, container } = setup();
    expect(row).toHaveAttribute("data-slot", "experience-logo-row");
    expect(within(row).getByText("KL")).toBeInTheDocument();
    expect(row).toHaveTextContent("No logo yet");
    expect(row).toHaveTextContent(HELPER);
    expect(within(row).getByRole("button", { name: "Replace" })).toBeInTheDocument();
    expect(within(row).queryByRole("button", { name: "Remove" })).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[EXP-035] with a stored logo it shows the label as the name, the image with its alt, and Remove", async () => {
    const { row, onRemove } = setup({
      hasLogo: true,
      logoUrl: "https://media.example/uploads/a-w128.webp",
      alt: "Company logo",
    });
    expect(row).toHaveTextContent("Company logo");
    expect(within(row).getByAltText("Company logo")).toBeInTheDocument();
    await userEvent.setup().click(within(row).getByRole("button", { name: "Remove" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("[EXP-035] the label names the hidden file input and a picked file name replaces the label", () => {
    const { row } = setup({
      label: "Institution logo",
      testId: "edu-logo",
      hasLogo: true,
      fileName: "uni.png",
    });
    expect(row).toHaveTextContent("uni.png");
    expect(row.querySelector('input[type="file"]')).toHaveAttribute(
      "aria-label",
      "Upload institution logo",
    );
  });

  it("[EXP-010] picking a file passes it to onFile", () => {
    const { row, onFile } = setup();
    const file = new File(["x"], "logo.png", { type: "image/png" });
    fireEvent.change(row.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [file] },
    });
    expect(onFile).toHaveBeenCalledWith(file);
  });

  it("[EXP-010] dropping a file on the row passes it to onFile", () => {
    const { row, onFile } = setup();
    const file = new File(["x"], "logo.png", { type: "image/png" });
    fireEvent.dragOver(row, { dataTransfer: { files: [file] } });
    expect(row).toHaveAttribute("data-over", "true");
    fireEvent.drop(row, { dataTransfer: { files: [file] } });
    expect(onFile).toHaveBeenCalledWith(file);
  });

  it("[EXP-010] a disabled row ignores a dropped file", () => {
    const { row, onFile } = setup({ disabled: true });
    fireEvent.drop(row, { dataTransfer: { files: [new File(["x"], "l.png")] } });
    expect(onFile).not.toHaveBeenCalled();
    expect(within(row).getByRole("button", { name: "Replace" })).toBeDisabled();
  });

  it("[EXP-010] an upload error replaces the helper as an alert", () => {
    const { row } = setup({ error: "Please upload an SVG, PNG, JPG or WebP logo." });
    expect(within(row).getByRole("alert")).toHaveTextContent(
      "Please upload an SVG, PNG, JPG or WebP logo.",
    );
    expect(row).not.toHaveTextContent(HELPER);
  });

  it("[EXP-010] while uploading it says Uploading… and Replace and Remove are disabled", () => {
    const { row } = setup({ uploading: true, hasLogo: true });
    expect(row).toHaveTextContent("Uploading…");
    expect(within(row).getByRole("button", { name: "Replace" })).toBeDisabled();
    expect(within(row).getByRole("button", { name: "Remove" })).toBeDisabled();
  });
});

describe("LogoTile", () => {
  it("[EXP-035] without a logo the tile shows the name's initials and is decorative", () => {
    const { container } = render(<LogoTile company="Kestrel Labs" logoUrl={null} size={48} />);
    const tile = container.querySelector('[data-slot="logo-tile"]');
    expect(tile).toHaveTextContent("KL");
    expect(tile).toHaveAttribute("aria-hidden", "true");
    expect(tile).toHaveClass("size-12");
  });

  it("[EXP-011] logoVariantKey picks the smallest variant at least the asked width", () => {
    const variants = [
      { key: "a-w256.webp", width: 256 },
      { key: "a-w128.webp", width: 128 },
    ];
    expect(logoVariantKey("a-w256.webp", variants, 96)).toBe("a-w128.webp");
    expect(logoVariantKey("a-w256.webp", variants, 200)).toBe("a-w256.webp");
    expect(logoVariantKey("a-w256.webp", variants, 400)).toBe("a-w256.webp");
    expect(logoVariantKey("a.webp", [], 96)).toBe("a.webp");
    expect(logoVariantKey(null, variants, 96)).toBeNull();
  });

  it("[TST-035] the circle shape rounds the tile fully and cover-crops the photo; square stays the default", () => {
    const photo = "https://media.example/uploads/p-w256.webp";
    const { row: circleRow, unmount } = setup({ shape: "circle", hasLogo: true, logoUrl: photo });
    const circle = circleRow.querySelector('[data-slot="logo-tile"]')!;
    expect(circle).toHaveClass("size-12", "rounded-full");
    expect(circle).not.toHaveClass("rounded-md");
    expect(circle.querySelector("img")).toHaveClass("object-cover");
    expect(circle.querySelector("img")).not.toHaveClass("object-contain");
    unmount();

    const { container } = render(
      <LogoTile company="Hana Sato" logoUrl={null} size={48} shape="circle" />,
    );
    const initials = container.querySelector('[data-slot="logo-tile"]')!;
    expect(initials).toHaveClass("rounded-full");
    expect(initials).toHaveTextContent("HS");

    const { row: squareRow } = setup({ hasLogo: true, logoUrl: photo });
    const square = squareRow.querySelector('[data-slot="logo-tile"]')!;
    expect(square).toHaveClass("size-12", "rounded-md");
    expect(square).not.toHaveClass("rounded-full");
    expect(square.querySelector("img")).toHaveClass("object-contain");
  });

  it("[TST-035] a photo row names its empty state, accepts rasters only and shows the given placeholder without a photo", () => {
    const { row, rerender } = setup({
      label: "Photo",
      shape: "circle",
      emptyLabel: "No photo yet",
      accept: "image/png,image/jpeg,image/webp",
      placeholder: <span data-testid="initials-avatar">HS</span>,
      uploadLabel: "Upload",
    });
    expect(row).toHaveTextContent("No photo yet");
    expect(row).not.toHaveTextContent("No logo yet");
    expect(within(row).getByTestId("initials-avatar")).toBeInTheDocument();
    expect(row.querySelector('[data-slot="logo-tile"]')).toBeNull();
    expect(row.querySelector('input[type="file"]')).toHaveAttribute(
      "accept",
      "image/png,image/jpeg,image/webp",
    );
    expect(within(row).getByRole("button", { name: "Upload" })).toBeInTheDocument();
    // With a photo the tile shows it and the placeholder is gone.
    rerender(
      <LogoField
        label="Photo"
        name="Hana Sato"
        logoUrl="https://media.example/uploads/p-w256.webp"
        hasLogo
        fileName={null}
        uploading={false}
        disabled={false}
        helper={HELPER}
        error={null}
        testId="experience-logo-row"
        shape="circle"
        emptyLabel="No photo yet"
        placeholder={<span data-testid="initials-avatar">HS</span>}
        onFile={() => {}}
        onRemove={() => {}}
      />,
    );
    expect(within(row).queryByTestId("initials-avatar")).toBeNull();
    expect(row.querySelector('[data-slot="logo-tile"] img')).toBeInTheDocument();
    expect(row).toHaveTextContent("Photo");
  });
});
