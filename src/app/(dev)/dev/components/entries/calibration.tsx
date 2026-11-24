// TEMPORARY (DSN-010): hand-built copies of Figma Button `59:366` and Input `87:661`, used only to
// calibrate the screenshot tolerance (e2e/design-system/calibration.spec.ts) before the real
// components exist. Task 8 (Button) and Task 10 (Input) replace them and delete this entry.
import type { CSSProperties } from "react";
import { Icon } from "@/shared/ui/icon/icon";

const button =
  "inline-flex items-center gap-space-2 rounded-md bg-primary px-space-4 py-space-2-5 text-label-small text-primary-foreground";

function CalibrationButton(props: { id: string; style?: CSSProperties; noIcon?: boolean }) {
  return (
    <button type="button" data-calibration={props.id} className={button} style={props.style}>
      Button
      {props.noIcon ? <span className="size-4" /> : <Icon name="arrow-right-02" size={16} />}
    </button>
  );
}

/*
 * Label and helper boxes are pinned to the Figma heights (18 and 16): Chrome's `normal` line height for
 * Manrope is 1.366 (17.76 and 16.39 px), Figma's auto line height rounds to whole pixels. The real
 * Input (Task 10) has to settle this; see docs/testing.md "Calibration".
 */
function CalibrationInput(props: { id: string; style?: CSSProperties; noBorder?: boolean }) {
  const inputId = `calibration-${props.id}`;
  return (
    <div
      data-calibration={props.id}
      className="flex w-80 flex-col gap-space-1-5"
      style={props.style}
    >
      <label htmlFor={inputId} className="h-[18px] text-label-small text-foreground">
        Role
      </label>
      <input
        id={inputId}
        data-calibration={`${props.id}-box`}
        readOnly
        value="Software Engineer"
        className={`w-full rounded-md border ${props.noBorder ? "border-transparent" : "border-input"} bg-background px-space-3 py-space-2-5 text-body-small text-foreground`}
      />
      <p className="h-4 text-caption text-muted-foreground">Shown on the card under your name.</p>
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
      <CalibrationInput id="input-no-border" noBorder />
      {/* Tolerance proof: background one palette step darker (white -> zinc 50) must fail too. */}
      <CalibrationInput
        id="input-off-by-one"
        style={{ "--background": "#fafafa" } as CSSProperties}
      />
    </div>
  );
}
