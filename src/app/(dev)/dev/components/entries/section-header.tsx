import { SectionHeader } from "@/shared/ui/section-header";

// Figma frame is 894px wide. The default variant (55:275) hides the suffix and shows the subtitle; the
// second instance shows suffix and action (no Figma variant, strict layer only).
export function SectionHeaderEntry() {
  return (
    <div className="flex flex-col gap-space-4">
      <div data-figma="section-header" className="w-[894px]">
        <SectionHeader title="Section" subtitle="One line that says what this section shows." />
      </div>
      <div data-figma="section-header-full" className="w-[894px]">
        <SectionHeader
          title="Section"
          suffix="·  suffix"
          subtitle="One line that says what this section shows."
          action={{ label: "View all", href: "/dev/components#section-header" }}
        />
      </div>
    </div>
  );
}
