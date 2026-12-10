/*
 * A label that rolls on hover or focus of its link/button: the text slides up and out while a copy (data-text)
 * rises into place (modelled on iboxlab.com's header). The wrapper must be a direct child of the hovered
 * `<a>`/`<button>` (see `.nav-roll` in motion.css); it keeps the label's own line height, so the size does not change.
 */
export function RollText({
  children,
  className = "",
  ...rest
}: {
  children: string;
  className?: string;
  "data-slot"?: string;
}) {
  return (
    <span className={`nav-roll ${className}`} {...rest}>
      <span className="nav-roll__in" data-text={children}>
        {children}
      </span>
    </span>
  );
}
