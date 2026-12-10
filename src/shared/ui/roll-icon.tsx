import type { ReactNode } from "react";

/** Icon version of RollText: on hover the icon slides up and a copy rises from below. Must be a direct child of the hovered `<a>`/`<button>`. */
export function RollIcon({ children }: { children: ReactNode }) {
  return (
    <span className="icon-roll">
      <span className="icon-roll__in">
        {children}
        <span className="icon-roll__copy" aria-hidden="true">
          {children}
        </span>
      </span>
    </span>
  );
}
