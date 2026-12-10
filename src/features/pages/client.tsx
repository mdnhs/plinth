// Client entry of the pages feature: re-exports the admin components without a "use client" directive of its own,
// so each component keeps its own client boundary (as the other features' client barrels).
export { PagesAdmin } from "./components/admin/pages-admin";
export { PageEditor, type PageEditorProps } from "./components/admin/page-editor";
