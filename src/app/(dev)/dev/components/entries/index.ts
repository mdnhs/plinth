// Gallery registry. Imported only by the dev route, so none of this reaches a production page.
// To add a component: write `entries/<name>.tsx` exporting a component that renders every variant and
// state (Light, Dark and accents come from the theme switcher), then register it below.
import { createElement, type ReactNode } from "react";
import { CalibrationEntry } from "./calibration";
import { ButtonEntry } from "./button";
import { BlogPostRowEntry } from "./blog-post-row";
import { CopiedToastEntry } from "./copied-toast";
import { ExperienceCardEntry } from "./experience-card";
import { ProjectCardEntry } from "./project-card";
import { ChipEntry } from "./chip";
import { InputEntry } from "./input";
import { SearchFieldEntry } from "./search-field";
import { SwitchEntry } from "./switch";
import { CheckboxEntry } from "./checkbox";
import { RadioEntry } from "./radio";
import { SegmentedControlEntry } from "./segmented-control";
import { SkeletonRowEntry } from "./skeleton-row";
import { EmptyStateEntry } from "./empty-state";
import { ToastEntry } from "./toast";
import { DialogEntry } from "./dialog";
import { MenuItemEntry } from "./menu-item";
import { DropdownMenuEntry } from "./dropdown-menu";
import { TooltipEntry } from "./tooltip";
import { SheetEntry } from "./sheet";
import { BottomSheetEntry } from "./bottom-sheet";
import { StatusBadgeEntry } from "./status-badge";
import { StatCardEntry } from "./stat-card";
import { TabEntry } from "./tab";
import { CountBadgeEntry } from "./count-badge";
import { StickyNavbarEntry } from "./sticky-navbar";
import { MobileNavbarEntry } from "./mobile-navbar";
import { BackToTopEntry } from "./back-to-top";
import { AvatarEntry } from "./avatar";
import { TextareaEntry } from "./textarea";
import { IconButtonEntry } from "./icon-button";
import { DividerHatchEntry } from "./divider-hatch";
import { IconsEntry } from "./icons";
import { NavLinkEntry } from "./nav-link";
import { SectionHeaderEntry } from "./section-header";
import { TextLinkEntry } from "./text-link";
import { ScalesEntry } from "./scales";
import { TypographyEntry } from "./typography";
import { AdminNavItemEntry } from "./admin-nav-item";
import { AdminSidebarEntry } from "./admin-sidebar";
import { AdminTopbarEntry } from "./admin-topbar";
import { AdminSaveBarEntry } from "./admin-save-bar";
import { AdminLeaveDialogEntry } from "./admin-leave-dialog";
import { AdminMobileBarsEntry } from "./admin-mobile-bars";
import { RichTextEditorEntry } from "./rich-text-editor";
import { RichTextContentEntry } from "./rich-text-content";
import { ExperienceGalleryItemEntry } from "./experience-gallery-item";

export type GalleryEntry = { name: string; title: string; node: ReactNode };

const ID = /^[a-z][a-z0-9-]*$/;

const titleFrom = (name: string) => {
  const words = name.replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export function createRegistry() {
  const list: GalleryEntry[] = [];
  return {
    /** `name` becomes the section id (`/dev/components#<name>`); `title` defaults to the name. */
    registerEntry(name: string, node: ReactNode, title: string = titleFrom(name)) {
      if (!ID.test(name)) throw new Error(`gallery entry "${name}" must be a lowercase id`);
      if (list.some((e) => e.name === name))
        throw new Error(`gallery entry "${name}" is already registered`);
      list.push({ name, title, node });
    },
    entries: (): readonly GalleryEntry[] => list,
  };
}

const registry = createRegistry();
export const registerEntry = registry.registerEntry;

registerEntry("typography", createElement(TypographyEntry));
registerEntry("scales", createElement(ScalesEntry), "Spacing, radius and elevation");
registerEntry("icons", createElement(IconsEntry));
// TEMPORARY (DSN-010): the real Button (Task 8) and the real Input (Task 10) with defect probes, used to
// calibrate the screenshot tolerance.
registerEntry("calibration", createElement(CalibrationEntry), "Calibration (temporary)");
registerEntry("nav-link", createElement(NavLinkEntry));
registerEntry("text-link", createElement(TextLinkEntry));
registerEntry("section-header", createElement(SectionHeaderEntry));
registerEntry("divider-hatch", createElement(DividerHatchEntry));
registerEntry("button", createElement(ButtonEntry));
registerEntry("icon-button", createElement(IconButtonEntry));
registerEntry("copied-toast", createElement(CopiedToastEntry));
registerEntry("experience-card", createElement(ExperienceCardEntry));
registerEntry("project-card", createElement(ProjectCardEntry));
registerEntry("blog-post-row", createElement(BlogPostRowEntry));
registerEntry("input", createElement(InputEntry));
registerEntry("textarea", createElement(TextareaEntry));
registerEntry("chip", createElement(ChipEntry));
registerEntry("search-field", createElement(SearchFieldEntry), "Search field");
registerEntry("switch", createElement(SwitchEntry));
registerEntry("checkbox", createElement(CheckboxEntry));
registerEntry("radio", createElement(RadioEntry));
registerEntry("segmented-control", createElement(SegmentedControlEntry), "Segmented control");
registerEntry("toast", createElement(ToastEntry));
registerEntry("dialog", createElement(DialogEntry));
registerEntry("empty-state", createElement(EmptyStateEntry), "Empty state");
registerEntry("skeleton-row", createElement(SkeletonRowEntry), "Skeleton row");
registerEntry("menu-item", createElement(MenuItemEntry), "Menu item");
registerEntry("dropdown-menu", createElement(DropdownMenuEntry), "Dropdown menu");
registerEntry("tooltip", createElement(TooltipEntry));
registerEntry("sheet", createElement(SheetEntry));
registerEntry("bottom-sheet", createElement(BottomSheetEntry), "Bottom sheet");
registerEntry("status-badge", createElement(StatusBadgeEntry), "Status badge");
registerEntry("stat-card", createElement(StatCardEntry), "Stat card");
registerEntry("tab", createElement(TabEntry));
registerEntry("count-badge", createElement(CountBadgeEntry), "Count badge");
registerEntry("avatar", createElement(AvatarEntry));
registerEntry("sticky-navbar", createElement(StickyNavbarEntry), "Sticky navbar");
registerEntry("mobile-navbar", createElement(MobileNavbarEntry), "Mobile navbar");
registerEntry("back-to-top", createElement(BackToTopEntry), "Back to top");
registerEntry("admin-nav-item", createElement(AdminNavItemEntry), "Admin nav item");
registerEntry("admin-sidebar", createElement(AdminSidebarEntry), "Admin sidebar");
registerEntry("admin-topbar", createElement(AdminTopbarEntry), "Admin topbar");
registerEntry("admin-save-bar", createElement(AdminSaveBarEntry), "Admin save bar");
registerEntry("admin-leave-dialog", createElement(AdminLeaveDialogEntry), "Admin leave dialog");
registerEntry("admin-mobile-bars", createElement(AdminMobileBarsEntry), "Admin mobile bars");
registerEntry("rich-text-editor", createElement(RichTextEditorEntry), "Rich text editor");
registerEntry("rich-text-content", createElement(RichTextContentEntry), "Rich text content");
registerEntry(
  "experience-gallery-item",
  createElement(ExperienceGalleryItemEntry),
  "Admin gallery item",
);

export const galleryEntries = registry.entries;
