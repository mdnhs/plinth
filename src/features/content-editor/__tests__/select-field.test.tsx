import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { SelectField } from "../components/select-field";

const options = [
  { value: "full-time", label: "Full-time" },
  { value: "contract", label: "Contract" },
];

describe("SelectField", () => {
  it("[EXP-035] the select is labelled and lists the given options with the current value", async () => {
    const { container } = render(
      <SelectField
        label="Employment type"
        value="contract"
        options={options}
        onChange={() => {}}
      />,
    );
    const select = screen.getByLabelText("Employment type");
    expect(select).toHaveValue("contract");
    expect(
      screen.getAllByRole("option").map((o) => [o.getAttribute("value"), o.textContent]),
    ).toEqual([
      ["full-time", "Full-time"],
      ["contract", "Contract"],
    ]);
    expect(select).toHaveAttribute("data-slot", "select");
    expect(select.closest('[data-slot="input-field"]')).not.toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("[EXP-035] choosing an option calls onChange with its value", async () => {
    const onChange = vi.fn();
    render(
      <SelectField
        label="Employment type"
        value="full-time"
        options={options}
        onChange={onChange}
      />,
    );
    await userEvent.setup().selectOptions(screen.getByLabelText("Employment type"), "Contract");
    expect(onChange).toHaveBeenCalledWith("contract");
  });

  it("[PRJ-038] an invalid select is aria-invalid and described by the given message id", () => {
    render(
      <SelectField
        id="type"
        label="Type"
        value=""
        options={[{ value: "", label: "No type" }]}
        onChange={() => {}}
        invalid
        describedBy="type-message"
      >
        <p id="type-message">Use 30 characters or fewer</p>
      </SelectField>,
    );
    const select = screen.getByLabelText("Type");
    expect(select).toHaveAttribute("id", "type");
    expect(select).toHaveAttribute("aria-invalid", "true");
    expect(select).toHaveAccessibleDescription("Use 30 characters or fewer");
  });

  it("[PRJ-038] a valid select has no aria-invalid and no description", () => {
    render(<SelectField label="Type" value="full-time" options={options} onChange={() => {}} />);
    const select = screen.getByLabelText("Type");
    expect(select).not.toHaveAttribute("aria-invalid");
    expect(select).not.toHaveAttribute("aria-describedby");
  });

  it("[PRJ-038] onBlur runs when the select loses focus", async () => {
    const onBlur = vi.fn();
    render(
      <>
        <SelectField
          label="Type"
          value="full-time"
          options={options}
          onChange={() => {}}
          onBlur={onBlur}
        />
        <button type="button">next</button>
      </>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByLabelText("Type"));
    await user.tab();
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it("[EXP-035] a disabled select cannot be changed", () => {
    render(
      <SelectField label="Type" value="full-time" options={options} onChange={() => {}} disabled />,
    );
    expect(screen.getByLabelText("Type")).toBeDisabled();
  });
});
