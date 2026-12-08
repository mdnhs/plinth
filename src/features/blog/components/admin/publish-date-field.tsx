// client: the Publish date field opens the date-time popover (BLG-039, BLG-043)
"use client";

import { useId, useState } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import { publishDateLabel } from "../../lib/admin";
import { SchedulePopover } from "./schedule-popover";

/**
 * Field / Publish date `98:3551` (BLG-039): Label/Small, then the box (1px `input`, radius md, padding 10/12, gap 8)
 * with the calendar, "When I click Publish" or the chosen date and time, and the chevron. It opens the date-time
 * popover; a past date backdates the post on Publish (BLG-005).
 */
export function PublishDateField({
  value,
  zone,
  disabled,
  onChange,
}: {
  value: string | null;
  zone: string;
  disabled: boolean;
  onChange: (value: string | null) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div data-slot="blog-publish-date" className="flex w-full flex-col gap-space-1-5">
      <span id={`${id}-label`} className="text-label-small leading-[18px] text-foreground">
        Publish date
      </span>
      <SchedulePopover
        mode="date"
        zone={zone}
        initial={value}
        open={open}
        onOpenChange={setOpen}
        onSchedule={(at) => onChange(at)}
        onClear={() => onChange(null)}
        trigger={
          <button
            type="button"
            disabled={disabled}
            aria-labelledby={`${id}-label ${id}-value`}
            data-slot="blog-publish-date-box"
            className="flex w-full cursor-pointer items-center gap-space-2 rounded-md border border-input bg-background px-space-3 py-space-2-5 text-left text-body-small text-foreground outline-none focus-visible:ring-focus disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
          >
            <Icon name="calendar-03" size={16} className="shrink-0" />
            <span id={`${id}-value`} className="min-w-px flex-1 truncate">
              {publishDateLabel(value, zone)}
            </span>
            <Icon name="arrow-down-01" size={16} className="shrink-0" />
          </button>
        }
      />
    </div>
  );
}
