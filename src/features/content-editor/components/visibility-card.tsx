// client: the visibility switches (EXP-040)
"use client";

import { Switch } from "@/shared/ui/switch";
import { EditorCard, ToggleRow, type SlotPrefix } from "./editor-card";

export type VisibilityItem = {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

/** Visibility card `100:5305` (OD-110): one labelled switch per item, in order. */
export function VisibilityCard({ slotPrefix, items }: SlotPrefix & { items: VisibilityItem[] }) {
  return (
    <EditorCard slotPrefix={slotPrefix} slot={`${slotPrefix}-visibility-card`} title="Visibility">
      {items.map((item) => (
        <ToggleRow
          key={item.id}
          slotPrefix={slotPrefix}
          title={item.label}
          description={item.description}
        >
          <Switch
            label={item.label}
            labelHidden
            checked={item.checked}
            onCheckedChange={item.onChange}
          />
        </ToggleRow>
      ))}
    </EditorCard>
  );
}
