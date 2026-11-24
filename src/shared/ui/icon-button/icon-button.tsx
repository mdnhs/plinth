import type { ComponentProps } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";

/*
 * Figma Icon Button 59:458 ("Square outline icon button used for socials and toggles"): Large 44 with a
 * 22px icon, Medium 40 / 20px, Small 32 / 16px; 1px input border inside the box, radius md.
 * Hover accent, Pressed border, Focus ring-focus. Figma has no variants beyond size.
 */
const sizes = {
  lg: { box: "size-11", icon: 22 },
  md: { box: "size-10", icon: 20 },
  sm: { box: "size-8", icon: 16 },
} as const;

type IconButtonProps = Omit<ComponentProps<"button">, "children" | "aria-label"> & {
  icon: IconName;
  /** Accessible name (aria-label): the button shows only an icon. */
  label: string;
  size: keyof typeof sizes;
};

export function IconButton({ icon, label, size, className, type, ...props }: IconButtonProps) {
  const s = sizes[size];
  const classes = [
    "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md border border-input bg-background text-foreground outline-none hover:bg-accent active:bg-border focus-visible:ring-focus disabled:pointer-events-none disabled:opacity-50",
    s.box,
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button
      data-slot="icon-button"
      type={type ?? "button"}
      aria-label={label}
      className={classes}
      {...props}
    >
      <Icon name={icon} size={s.icon} />
    </button>
  );
}
