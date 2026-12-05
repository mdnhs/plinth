// Client entry of the experience feature: re-exports client components without a "use client" directive of its own,
// so each component keeps its own client boundary (same rule as the profile feature's client barrel).
export { ExperienceList, type ExperienceListProps } from "./components/admin/experience-list";
export { ExperienceEditor, type ExperienceEditorProps } from "./components/admin/experience-editor";
export {
  GalleryItem,
  type GalleryItemProps,
  type GalleryItemState,
} from "./components/admin/gallery-item";
