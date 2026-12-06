import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ChipInput, type ChipInputProps } from "../components/chip-input";

function Harness(
  props: Partial<ChipInputProps> & { initial?: string[]; onValue?: (v: string[]) => void },
) {
  const { initial = [], onValue, ...rest } = props;
  const [value, setValue] = useState(initial);
  return (
    <ChipInput
      slot="project-stack"
      label="Stack"
      max={3}
      maxLength={8}
      hint="Press Enter to add"
      suggestions={() => []}
      {...rest}
      value={value}
      onChange={(next) => {
        setValue(next);
        onValue?.(next);
      }}
    />
  );
}

describe("ChipInput", () => {
  it("[CED-001] labels the input, counts against max and shows the hint and the placeholder only when empty", async () => {
    const user = userEvent.setup();
    render(<Harness placeholder="Add a tool…" />);
    const input = screen.getByLabelText("Stack");
    expect(screen.getByText("0 / 3")).toBeInTheDocument();
    expect(input).toHaveAttribute("placeholder", "Add a tool…");
    expect(screen.getByTestId("project-stack-suggestions")).toHaveTextContent(
      "· Press Enter to add",
    );
    await user.type(input, "Next.js{Enter}");
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
    expect(input).not.toHaveAttribute("placeholder");
  });

  it("[CED-002] cuts a chip to maxLength, ignores a duplicate in any case and disables the input at max", async () => {
    const user = userEvent.setup();
    const onValue = vi.fn();
    render(<Harness initial={["Hono"]} onValue={onValue} />);
    const input = screen.getByLabelText("Stack");
    await user.type(input, "TypeScript{Enter}");
    expect(onValue).toHaveBeenLastCalledWith(["Hono", "TypeScri"]);
    await user.type(input, "HONO{Enter}");
    expect(onValue).toHaveBeenCalledTimes(1);
    await user.clear(input);
    await user.type(input, "Neon{Enter}");
    expect(screen.getByText("3 / 3")).toBeInTheDocument();
    expect(input).toBeDisabled();
  });

  it("[CED-003] asks for suggestions with the typed text, adds one on click and hides them when full", async () => {
    const user = userEvent.setup();
    const suggestions = vi.fn((typed: string) => (typed ? ["Drizzle"] : ["Drizzle", "Zod"]));
    render(
      <Harness
        initial={["Hono"]}
        suggestions={suggestions}
        suggestionsTestId="custom-suggestions"
        max={2}
      />,
    );
    const box = screen.getByTestId("custom-suggestions");
    expect(
      within(box)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Drizzle", "Zod"]);
    await user.type(screen.getByLabelText("Stack"), "dr");
    expect(suggestions).toHaveBeenLastCalledWith("dr");
    await user.click(within(box).getByRole("button", { name: "Add Drizzle" }));
    expect(screen.getByRole("button", { name: "Remove Drizzle" })).toBeInTheDocument();
    expect(within(box).queryAllByRole("button")).toHaveLength(0);
  });

  it("[CED-004] shows an error under the box and marks the input invalid", () => {
    render(<Harness error="Add at least one tool" />);
    expect(screen.getByText("Add at least one tool")).toBeInTheDocument();
    expect(screen.getByLabelText("Stack")).toHaveAttribute("aria-invalid", "true");
  });
});
