import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";

/**
 * `Banner / Missing logos` (`97:2785`): `destructive-subtle` fill, 1px `destructive-border`, radius lg, padding
 * 12/12/12/16, gap 12; 20px alert-circle in `destructive`; the title (Label/Strong `foreground`) over the names line
 * (Caption `muted-foreground`), gap 2; Upload logos (outline, upload-04). Shown only while a visible technology has
 * no logo (TEC-030); Upload logos opens the first one (TEC-044). Below lg (TEC-050, OD-183; undrawn) it is compact:
 * full width, items at the top, and Upload logos (44 high) wraps under the text, aligned with it.
 */
export function MissingLogosBanner({
  title,
  description,
  onUpload,
}: {
  title: string;
  description: string;
  onUpload: (opener: HTMLElement) => void;
}) {
  return (
    <div
      role="status"
      data-slot="tech-missing-banner"
      className="flex items-center gap-space-3 rounded-lg border border-destructive-border bg-destructive-subtle py-space-3 pr-space-3 pl-space-4 max-lg:flex-wrap max-lg:items-start"
    >
      <Icon name="alert-circle" size={20} className="shrink-0 text-destructive" />
      <div
        data-slot="tech-missing-banner-text"
        className="flex min-w-px flex-1 flex-col gap-space-0-5 max-lg:basis-[calc(100%-32px)]"
      >
        <p
          data-slot="tech-missing-banner-title"
          className="text-label-strong leading-[19px] text-foreground"
        >
          {title}
        </p>
        <p
          data-slot="tech-missing-banner-description"
          className="text-caption leading-4 text-muted-foreground"
        >
          {description}
        </p>
      </div>
      <Button
        variant="outline"
        leadingIcon="upload-04"
        data-slot="tech-missing-banner-upload"
        // Width pinned to Figma (138): Chrome sets the Manrope label about 1px narrower.
        className="w-[138px] max-lg:ml-8 max-lg:h-11"
        onClick={(event) => onUpload(event.currentTarget)}
      >
        Upload logos
      </Button>
    </div>
  );
}
