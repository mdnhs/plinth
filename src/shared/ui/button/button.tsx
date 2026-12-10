import type { ComponentProps } from "react";
import { cva } from "class-variance-authority";
import { Slot } from "radix-ui";
import { RollText } from "@/shared/ui/roll-text";
import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";

export type ButtonVariant = "primary" | "outline" | "ghost" | "destructive";

/*
 * Figma Button 59:441: Label/Small 13 Medium, padding 10/16, gap 8, radius md, 16px icons.
 * Hover/Pressed per variant node: Primary #27272a / #000 (tokens primary-hover/-pressed), Outline and
 * Ghost accent / border, Destructive destructive / destructive-strong. Disabled = 50% opacity.
 * Focus: Outline and Ghost have the 1px ring border in Figma, so they use the project ring-focus (Ghost
 * grows by the border like Figma: 100x40). Primary Focus 59:376 has NO border (98x38), so Primary and
 * Destructive get only the 3px accent shadow of ring-focus, spelled out here because ring-focus adds
 * the border (docs/figma-issues.md).
 * Text labels roll on hover (RollText, same as the navbar). Plain strings, not cn: tailwind-merge would drop text-label-small next to a text colour.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-space-2 rounded-md px-space-4 py-space-2-5 text-label-small whitespace-nowrap transition-[background-color,border-color,color,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.98] outline-none select-none disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:focus-forced",
        outline:
          "border border-input bg-background text-foreground hover:bg-accent active:bg-border focus-visible:ring-focus",
        ghost: "text-foreground hover:bg-accent active:bg-border focus-visible:ring-focus",
        destructive:
          "bg-destructive text-primary-foreground hover:bg-destructive-strong active:bg-destructive-strong disabled:bg-destructive-disabled focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:focus-forced",
      },
    },
  },
);

type ButtonProps = ComponentProps<"button"> & {
  variant?: ButtonVariant;
  asChild?: boolean;
  leadingIcon?: IconName;
  trailingIcon?: IconName;
};

export function Button({
  variant = "primary",
  asChild = false,
  leadingIcon,
  trailingIcon,
  className,
  children,
  type,
  ...props
}: ButtonProps) {
  const classes = [buttonVariants({ variant }), className].filter(Boolean).join(" ");
  if (asChild) {
    return (
      <Slot.Root data-slot="button" data-variant={variant} className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button
      data-slot="button"
      data-variant={variant}
      type={type ?? "button"}
      className={classes}
      {...props}
    >
      {leadingIcon ? <Icon name={leadingIcon} size={16} /> : null}
      {typeof children === "string" ? <RollText>{children}</RollText> : children}
      {trailingIcon ? <Icon name={trailingIcon} size={16} /> : null}
    </button>
  );
}
