// Client entry of the tech stack feature: re-exports client components without a "use client" directive of its own,
// so each component keeps its own client boundary (same rule as the education feature's client barrel).
export { TechStackAdmin, type TechStackAdminProps } from "./components/admin/tech-stack-admin";
