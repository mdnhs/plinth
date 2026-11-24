import { IconButton } from "@/shared/ui/icon-button";

// Figma Icon Button 59:458: Large 44, Medium 40, Small 32, each Default/Hover/Focus/Pressed. The Focus
// frames are padded 3px (Figma Focus renders are 6px larger) and drop the shadow for the visual layer
// (the Figma render shows the border only); `*-focus-ring` keeps the real ring. States are forced by the specs.
const sizes = ["lg", "md", "sm"] as const;
const states = ["default", "hover", "focus", "pressed"] as const;

export function IconButtonEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      {sizes.flatMap((size) =>
        states.map((s) => (
          <div
            key={`${size}-${s}`}
            data-figma={`icon-button-${size}-${s}`}
            className={
              s === "focus"
                ? "inline-flex bg-background p-[3px] [&>button:focus-visible]:shadow-none"
                : "inline-flex"
            }
          >
            <IconButton icon="arrow-right-02" label={`Next ${size} ${s}`} size={size} />
          </div>
        )),
      )}
      {sizes.map((size) => (
        <div
          key={size}
          data-figma={`icon-button-${size}-focus-ring`}
          className="inline-flex bg-background p-[3px]"
        >
          <IconButton icon="arrow-right-02" label={`Next ${size} ring`} size={size} />
        </div>
      ))}
    </div>
  );
}
