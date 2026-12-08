// Client entry of the testimonials feature: re-exports client components without a "use client" directive of its own,
// so each component keeps its own client boundary (same rule as the education feature's client barrel).
export {
  TestimonialsAdmin,
  type TestimonialsAdminProps,
} from "./components/admin/testimonials-admin";
