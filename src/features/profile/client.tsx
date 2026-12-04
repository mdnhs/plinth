// Client entry of the profile feature: re-exports client components without a "use client" directive of its own,
// so each component keeps its own client boundary and a page that needs one of them (the home page's navbar)
// does not pull the others (the editor and its cover picker) into its bundle.
export { ProfileEditor, type ProfileEditorProps } from "./components/profile-editor";
export { HomeNavbar, type HomeNavbarProps } from "./components/home-navbar";
