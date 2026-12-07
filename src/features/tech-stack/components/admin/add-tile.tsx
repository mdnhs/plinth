import { Icon } from "@/shared/ui/icon/icon";

/**
 * Add tile (`97:2846`): 104 wide, at least 96 high (it stretches with its row), dashed `border-strong`, radius lg,
 * padding 14/12/12, gap 8; 20px plus-sign and "Add" (Label/Small `muted-foreground`). Named "Add technology to
 * <Group>" so each group's tile is told apart (TEC-031).
 */
export function AddTile({
  groupName,
  onAdd,
}: {
  groupName: string;
  onAdd: (opener: HTMLElement) => void;
}) {
  return (
    <li className="flex">
      <button
        type="button"
        aria-label={`Add technology to ${groupName}`}
        data-slot="tech-add-tile"
        onClick={(event) => onAdd(event.currentTarget)}
        className="flex min-h-[96px] w-[104px] cursor-pointer flex-col items-center justify-center gap-space-2 rounded-lg border border-dashed border-border-strong px-space-3 pt-space-3-5 pb-space-3 text-muted-foreground outline-none hover:bg-accent focus-visible:ring-focus"
      >
        <Icon name="plus-sign" size={20} />
        <span className="text-label-small leading-[18px]">Add</span>
      </button>
    </li>
  );
}
