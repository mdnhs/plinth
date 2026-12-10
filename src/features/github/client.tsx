// Client entry of the GitHub feature: re-exports client components without a "use client" directive of its own, so
// each component keeps its own client boundary. Only the admin card and (Task 5) the public Retry island; nothing
// here reaches a server module or the token (GHB-022).
export { GithubCard, type GithubCardProps } from "./components/admin/github-card";
