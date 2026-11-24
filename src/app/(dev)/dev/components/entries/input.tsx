import { Input } from "@/shared/ui/input";

// Every Figma Input state (87:717): Default 87:661, Focus 87:674, Error 87:687, Error focus 170:159,
// Disabled 87:704. Focus and Error focus are forced by the spec (keyboard focus on the field). The Focus
// renders are 326 wide (3px ring each side), so those frames carry 3px side padding. In Figma the Error
// variants show the same sentence as the helper.
const text = "Shown on the card under your name.";
const states = [
  { name: "default", props: { helper: text } },
  { name: "focus", props: { helper: text } },
  { name: "error", props: { error: text } },
  { name: "error-focus", props: { error: text } },
  { name: "disabled", props: { helper: text, disabled: true } },
] as const;

export function InputEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      {states.map(({ name, props }) => (
        <div
          key={name}
          data-figma={`input-${name}`}
          className={name === "focus" || name === "error-focus" ? "w-[326px] px-[3px]" : "w-80"}
        >
          <Input label="Role" defaultValue="Software Engineer" {...props} />
        </div>
      ))}
      <div data-figma="input-placeholder" className="w-80">
        <Input label="Role" placeholder="Your role" />
      </div>
      <div data-figma="input-counter" className="w-80">
        <Input label="Role" counter="0 / 160" helper={text} />
      </div>
    </div>
  );
}
