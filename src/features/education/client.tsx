// Client entry of the education feature: re-exports client components without a "use client" directive of its own,
// so each component keeps its own client boundary (same rule as the experience feature's client barrel).
export { EducationAdmin, type EducationAdminProps } from "./components/admin/education-admin";
