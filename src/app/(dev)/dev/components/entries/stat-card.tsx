import { StatCard } from "@/shared/ui/stat-card";

// Figma Stat Card 85:689 (260x128, "Unread messages" / "2" / "Oldest waiting 2 days" with the inbox icon).
// The export sits on the canvas grey (the corners outside the 14px radius), so the frame is `bg-border`.
export function StatCardEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div data-figma="stat-card" className="flex w-[260px] bg-border">
        <StatCard label="Unread messages" value="2" hint="Oldest waiting 2 days" icon="inbox" />
      </div>
      <div data-figma="stat-card-bare" className="flex w-[260px]">
        <StatCard label="Published posts" value={14} />
      </div>
    </div>
  );
}
