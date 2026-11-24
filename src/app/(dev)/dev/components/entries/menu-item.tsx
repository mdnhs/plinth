import { MenuItem } from "@/shared/ui/menu-item";

// Figma Menu Item 116:759: State Default 116:740, Hover 116:746, Destructive 116:752, each 200x34 on white
// (`background`). Hover is a CSS state (hover or a menu's data-highlighted): the spec forces it with
// hover() on the Hover instance; the Figma Destructive state shows the pencil-edit-02 icon like the others.
const states = ["default", "hover", "destructive"] as const;

export function MenuItemEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      {states.map((s) => (
        <div
          key={s}
          data-figma={`menu-item-${s}`}
          className="flex w-[200px] flex-col bg-background"
        >
          <MenuItem icon="pencil-edit-02" destructive={s === "destructive"}>
            Edit
          </MenuItem>
        </div>
      ))}
    </div>
  );
}
