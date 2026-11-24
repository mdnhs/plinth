import { SectionHeader } from "@/shared/ui/section-header";

// Figma frame is 894px wide.
export function SectionHeaderEntry() {
  return (
    <div data-figma="section-header" className="w-[894px]">
      <SectionHeader
        eyebrow="· suffix"
        title="Section"
        description="One line that says what this section shows."
      />
    </div>
  );
}
