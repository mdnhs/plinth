// TEMPORARY (DSN-010): the Button subject is now the REAL Button (Task 8) rendering Figma `59:366`; the
// Input subject is still a hand-built copy of `87:661`, used only to calibrate the screenshot tolerance
// (e2e/design-system/calibration.spec.ts). Task 10 replaces the Input and deletes this entry.
import type { CSSProperties } from "react";
import { Button } from "@/shared/ui/button";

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
