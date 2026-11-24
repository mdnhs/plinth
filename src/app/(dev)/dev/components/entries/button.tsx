import { Button, type ButtonVariant } from "@/shared/ui/button";

// Every Figma Button variant and state (59:441). Hover, Pressed and Focus are CSS states: the specs
// force them (hover(), mouse.down(), focus()) on these instances. Focus frames are padded 3px (the Figma
// Focus renders are 6px larger than the button) and drop the 3px shadow for the visual layer, because
// the Figma render shows the border but not the spread (docs/figma-issues.md); `*-focus-ring` keeps the real ring.
// Figma Primary, Outline, Ghost and Destructive all show the trailing arrow (Trailing icon on by default).
const variants: ButtonVariant[] = ["primary", "outline", "ghost", "destructive"];
const states = ["default", "hover", "focus", "pressed", "disabled"] as const;
const hasState = (v: ButtonVariant, s: (typeof states)[number]) =>
  v !== "destructive" || s === "default" || s === "hover" || s === "disabled";

export function ButtonEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      {variants.flatMap((v) =>
        states
          .filter((s) => hasState(v, s))
          .map((s) => (
            <div
              key={`${v}-${s}`}
              data-figma={`button-${v}-${s}`}
              className={
                s === "focus"
                  ? "inline-flex bg-background p-[3px] [&>button:focus-visible]:shadow-none"
                  : "inline-flex"
              }
            >
              <Button variant={v} trailingIcon="arrow-right-02" disabled={s === "disabled"}>
                Button
              </Button>
            </div>
          )),
      )}
      {variants.map((v) => (
        <div
          key={v}
          data-figma={`button-${v}-focus-ring`}
          className="inline-flex bg-background p-[3px]"
        >
          <Button variant={v} trailingIcon="arrow-right-02">
            Button
          </Button>
        </div>
      ))}
      <div data-figma="button-leading" className="inline-flex">
        <Button leadingIcon="copy-01" trailingIcon="arrow-right-02">
          Copy
        </Button>
      </div>
      <div data-figma="button-aschild" className="inline-flex">
        <Button asChild variant="outline">
          <a href="/dev/components#button">Link button</a>
        </Button>
      </div>
    </div>
  );
}
