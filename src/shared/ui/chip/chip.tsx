// client: the remove button takes an onClick handler
"use client";

import type { ComponentProps, ReactNode } from "react";
import { Icon } from "@/shared/ui/icon/icon";

type ChipProps = Omit<ComponentProps<"span">, "children"> & {
  children: ReactNode;
  /** Shows the remove button (Figma "Remove", 14px cancel-01); without it the chip is plain text. */
  onRemove?: () => void;
};

/*
 * Figma Chip 87:725: muted fill, radius sm (6), padding 4 / 6 / 4 / 10, gap 4, Label/Small 13 Medium
 * (18px line, pinned: Chrome's `normal` is 17.76), 14px remove icon. 77x26 with "Next.js".
 * Plain strings, not cn for the text style: tailwind-merge would drop text-label-small next to a colour.
 */
export function Chip({ children, onRemove, className, ...props }: ChipProps) {
  const name = typeof children === "string" ? `Remove ${children}` : "Remove";
  return (
    <span
      data-slot="chip"
      {...props}
      className={[
        "inline-flex items-center gap-space-1 rounded-sm bg-muted py-space-1 pr-space-1-5 pl-space-2-5 text-label-small leading-[18px] whitespace-nowrap text-foreground",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
      {onRemove ? (
        <button
          type="button"
          data-slot="chip-remove"
          aria-label={name}
          onClick={onRemove}
          className="inline-flex size-3.5 shrink-0 cursor-pointer items-center justify-center rounded-xs outline-none focus-visible:ring-focus"
        >
          <Icon name="cancel-01" size={14} />
        </button>
      ) : null}
    </span>
  );
}
