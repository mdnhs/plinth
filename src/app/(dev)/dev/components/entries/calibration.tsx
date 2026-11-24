// TEMPORARY (DSN-010): the real Button (Task 8) and the real Input (Task 10) rendering Figma `59:366` and
// `87:661`, plus one-defect probes, used only to calibrate the screenshot tolerance
// (e2e/design-system/calibration.spec.ts).
import type { CSSProperties } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

function CalibrationButton(props: { id: string; style?: CSSProperties; noIcon?: boolean }) {
  return (
    <Button
      data-calibration={props.id}
      style={props.style}
      trailingIcon={props.noIcon ? undefined : "arrow-right-02"}
    >
      Button
      {props.noIcon ? <span className="size-4" /> : null}
    </Button>
  );
}

function CalibrationInput(props: { id: string; style?: CSSProperties; boxStyle?: CSSProperties }) {
  return (
    <div data-calibration={props.id} className="w-80" style={props.style}>
      <Input
        label="Role"
        defaultValue="Software Engineer"
        helper="Shown on the card under your name."
        style={props.boxStyle}
      />
    </div>
  );
}

export function CalibrationEntry() {
  return (
    <div className="flex flex-col items-start gap-space-6">
      <CalibrationButton id="button" />
      {/* Probe for the expectMatchesFigma self-test: keeps the Light primary colours in Dark. */}
      <CalibrationButton
        id="button-light-only"
        style={{ "--primary": "#18181b", "--primary-foreground": "#fafafa" } as CSSProperties}
      />
      {/* Tolerance proof: primary one palette step lighter (zinc 900 -> 800) must fail the screenshot. */}
      <CalibrationButton
        id="button-off-by-one"
        style={{ "--primary": "#27272a" } as CSSProperties}
      />
      {/* Visual-layer proof: a missing glyph (the trailing icon) must fail. */}
      <CalibrationButton id="button-no-icon" noIcon />
      <CalibrationInput id="input" />
      {/* Visual-layer proof: a missing 1px border (same size, transparent) must fail. */}
      <CalibrationInput id="input-no-border" boxStyle={{ borderColor: "transparent" }} />
      {/* Tolerance proof: background one palette step darker (white -> zinc 50) must fail too. */}
      <CalibrationInput
        id="input-off-by-one"
        style={{ "--background": "#fafafa" } as CSSProperties}
      />
    </div>
  );
}
