import { Textarea } from "@/shared/ui/textarea";

// Figma renders the Textarea, Chip and Search Field symbols on the canvas grey (`border`), so their
// baseline frames sit on bg-border. Figma Textarea 87:718 (480x134): label "Summary", counter "118 / 180", two-line value, helper. Error and
// Disabled have no Figma node; they reuse the Input state rules (checked by the strict layer only).
const value =
  "Own features end-to-end from planning through deployment, translating business requirements into scalable technical solutions.";
const helper = "Shown collapsed on the card — keep it to 2 lines (≈180 characters).";

export function TextareaEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div data-figma="textarea" className="w-[480px] bg-border">
        <Textarea label="Summary" counter="118 / 180" helper={helper} defaultValue={value} />
      </div>
      <div data-figma="textarea-error" className="w-[480px]">
        <Textarea label="Summary" counter="118 / 180" error="Too long." defaultValue={value} />
      </div>
      <div data-figma="textarea-disabled" className="w-[480px]">
        <Textarea label="Summary" helper={helper} defaultValue={value} disabled />
      </div>
      <div data-figma="textarea-grow" className="w-[480px]">
        <Textarea label="Summary" defaultValue={`${value}\n${value}\n${value}`} />
      </div>
    </div>
  );
}
