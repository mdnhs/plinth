import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import { icons, type IconName } from "./icons";

type IconProps = {
  name: IconName;
  size?: 12 | 14 | 16 | 18 | 20 | 22 | 24;
  className?: string;
  /** Accessible name. Without it the icon is decorative and hidden from assistive tech. */
  label?: string;
};

/** The only import site of the icon package. Color comes from currentColor. */
export function Icon({ name, size = 24, className, label }: IconProps) {
  return (
    <HugeiconsIcon
      icon={icons[name]}
      size={size}
      // Figma keeps a 1.5px stroke when an icon instance is resized (16 and 20 px), so scale the
      // stroke against the 24 viewBox; at 16px a plain 1.5 renders 1px (found by the DSN-010 visual layer).
      strokeWidth={(1.5 * 24) / size}
      color="currentColor"
      className={cn("shrink-0", className)}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    />
  );
}
