// Client entry of the projects feature: re-exports client components without a "use client" directive of its own,
// so each component keeps its own client boundary (same rule as the experience feature's client barrel).
export { ProjectList, type ProjectListProps } from "./components/admin/project-list";
export { ProjectEditor, type ProjectEditorProps } from "./components/admin/project-editor";
