import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import { icons, type IconName } from "./icons";

type IconProps = {
  name: IconName;
  size?: 16 | 20 | 24;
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
      strokeWidth={1.5}
      color="currentColor"
      className={cn("shrink-0", className)}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    />
  );
}
