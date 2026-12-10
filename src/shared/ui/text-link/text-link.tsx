import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/shared/ui/icon/icon";

type TextLinkProps = {
  href: string;
  external?: boolean;
  /** Next.js link prefetch; off for targets that render per request (each prefetch would be a server render). */
  prefetch?: boolean;
  children: ReactNode;
};

/*
 * Figma Text Link 64:1542: SemiBold 14 label plus a 16px arrow. Hover and Focus turn brand-foreground;
 * Focus adds ring-focus (1px border, radius-xs), taken with -1px margin so nothing moves.
 */
// Plain strings, not cn: tailwind-merge would drop text-label-strong next to text-foreground.
const classes = [
  "group/link inline-flex items-center gap-space-1 text-label-strong text-foreground transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] outline-none",
  "hover:text-brand-foreground focus-visible:-m-px focus-visible:rounded-xs focus-visible:text-brand-foreground focus-visible:ring-focus",
].join(" ");

export function TextLink({ href, external = false, prefetch, children }: TextLinkProps) {
  const content = (
    <>
      <span>{children}</span>
      <Icon
        name="arrow-up-right-01"
        size={16}
        className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5"
      />
    </>
  );
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={classes}>
        {content}
      </a>
    );
  }
  return (
    <Link href={href} prefetch={prefetch} className={classes}>
      {content}
    </Link>
  );
}
