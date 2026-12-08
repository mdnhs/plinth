// Client entry of the content editor kit: re-exports client components without a "use client" directive of its own,
// so each component keeps its own client boundary (same rule as the experience feature's client barrel).
export { EditorCard, MobileGroupLabel, ToggleRow, type SlotPrefix } from "./components/editor-card";
export { ReadinessList, type ReadinessCheck } from "./components/readiness-list";
export { ActionsSheet, ActionsSheetItem } from "./components/actions-sheet";
export { ChipInput, type ChipInputProps } from "./components/chip-input";
export { GalleryCard, useLiftedTile, type GalleryCardProps } from "./components/gallery-card";
export {
  GalleryItem,
  type GalleryItemProps,
  type GalleryItemState,
} from "./components/gallery-item";
export { LogoField, type LogoFieldProps } from "./components/logo-field";
export { LogoTile, logoVariantKey, type LogoTileShape } from "./components/logo-tile";
export { MobileGallery, type MobileGalleryProps } from "./components/mobile-gallery";
export { SelectField, type SelectFieldProps, type SelectOption } from "./components/select-field";
export {
  SideSheetEditor,
  useSideSheetClose,
  type SideSheetEditorProps,
} from "./components/side-sheet-editor";
export { SharingCard, type SharingCardProps, type SharingField } from "./components/sharing-card";
export { VisibilityCard, type VisibilityItem } from "./components/visibility-card";
export { mediaUrl, thumbKey } from "./lib/media";
export {
  formatMegabytes,
  formatSizeLimit,
  isSvgFile,
  PHOTO_UPLOAD_RULE,
  precheckImage,
  uploadImage,
  type UploadDeps,
  type UploadedImage,
  type UploadFailure,
  type UploadResult,
  type UploadRule,
  type UploadTarget,
} from "./lib/upload";
export {
  GALLERY_MAX,
  useGalleryEditor,
  type GalleryEditor,
  type GalleryEditorOptions,
  type PendingTile,
} from "./lib/use-gallery-editor";
