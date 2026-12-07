// client: Radix Popover with date and time inputs in the site time zone (BLG-043, OD-189)
"use client";

import { Popover } from "radix-ui";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { FIELD_BOX } from "@/shared/ui/input/field-message";
import { Button } from "@/shared/ui/button";
import { scheduleIssue } from "../../lib/visibility";
import { timeSteps, zonedInstant, zonedParts } from "../../lib/admin";

const STEPS = timeSteps();

/** The next 15-minute step at least `minutes` ahead, in the zone. */
function defaultParts(zone: string, now: Date, minutes = 60) {
  const ahead = new Date(now.getTime() + minutes * 60_000);
  const parts = zonedParts(ahead, zone);
  const [h, m] = parts.time.split(":").map(Number) as [number, number];
  const rounded = Math.ceil(m / 15) * 15;
  if (rounded === 60) {
    return zonedParts(new Date(ahead.getTime() + (60 - m) * 60_000), zone);
  }
  return {
    date: parts.date,
    time: `${String(h).padStart(2, "0")}:${String(rounded).padStart(2, "0")}`,
  };
}

export type SchedulePopoverProps = {
  /** The site time zone (OD-189). */
  zone: string;
  /** The popover's trigger (the bar's Schedule or the Publish date field). */
  trigger: ReactNode;
  /**
   * `schedule`: "Schedule post", 1 minute to 1 year ahead (BLG-006). `date`: the Publish date field, any date
   * (a past one backdates on Publish, BLG-005), with "When I click Publish" to clear it.
   */
  mode?: "schedule" | "date";
  /** The value shown when it opens (ISO), else the next step an hour ahead. */
  initial?: string | null;
  onSchedule: (at: string) => void;
  /** `date` mode: back to "When I click Publish". */
  onClear?: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
};

/**
 * The schedule popover (BLG-043; undrawn, the shared popover look of RTE-013, OD-189): a date input, a time select
 * in 15-minute steps, "Times are in <zone>", an inline error for a time under 1 minute ahead or in the past, Cancel
 * and "Schedule post".
 */
export function SchedulePopover({
  zone,
  trigger,
  mode = "schedule",
  initial,
  onSchedule,
  onClear,
  open,
  onOpenChange,
}: SchedulePopoverProps) {
  const id = useId();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    const parts = initial ? zonedParts(initial, zone) : defaultParts(zone, new Date());
    setDate(parts.date);
    setTime(STEPS.includes(parts.time) ? parts.time : parts.time.slice(0, 3) + "00");
    setError(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const at = zonedInstant(date, time, zone);
    if (!at) {
      setError("Choose a valid date");
      return;
    }
    if (mode === "schedule") {
      const issue = scheduleIssue(new Date(at), new Date());
      if (issue) {
        setError(issue);
        return;
      }
    }
    onSchedule(at);
    onOpenChange(false);
  };

  const title = mode === "schedule" ? "Schedule post" : "Publish date";
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (next) reset();
        onOpenChange(next);
      }}
    >
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          data-slot="blog-schedule-popover"
          aria-label={title}
          sideOffset={6}
          align="end"
          className="z-50 flex w-[320px] flex-col gap-space-3 rounded-lg border border-border bg-background p-space-3 shadow-md outline-none"
        >
          <form onSubmit={submit} className="flex flex-col gap-space-3" noValidate>
            <p className="text-label-strong text-foreground">{title}</p>
            <div className="flex gap-space-2">
              <div className="flex min-w-px flex-1 flex-col gap-space-1-5">
                <label htmlFor={`${id}-date`} className="text-label-small text-foreground">
                  Date
                </label>
                <input
                  id={`${id}-date`}
                  type="date"
                  value={date}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={`${id}-zone${error ? ` ${id}-error` : ""}`}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setError(null);
                  }}
                  className={FIELD_BOX}
                />
              </div>
              <div className="flex w-[104px] flex-col gap-space-1-5">
                <label htmlFor={`${id}-time`} className="text-label-small text-foreground">
                  Time
                </label>
                <select
                  id={`${id}-time`}
                  value={time}
                  aria-describedby={`${id}-zone`}
                  onChange={(e) => {
                    setTime(e.target.value);
                    setError(null);
                  }}
                  className={FIELD_BOX}
                >
                  {STEPS.map((step) => (
                    <option key={step} value={step}>
                      {step}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p id={`${id}-zone`} className="text-caption text-muted-foreground">
              Times are in {zone}
            </p>
            {error ? (
              <p
                id={`${id}-error`}
                role="alert"
                data-slot="blog-schedule-error"
                className="text-caption text-destructive"
              >
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-space-2">
              {mode === "date" && onClear ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="mr-auto"
                  onClick={() => {
                    onClear();
                    onOpenChange(false);
                  }}
                >
                  When I click Publish
                </Button>
              ) : null}
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit">{mode === "schedule" ? "Schedule post" : "Set date"}</Button>
            </div>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
