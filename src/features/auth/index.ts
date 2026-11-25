export { createAuth, getAuth, DEFAULT_ISSUER, type Auth, type AuthConfig } from "./server/auth";
export { requireOwner } from "./server/require-owner";
export { authRoutes } from "./api/auth-routes";
export type { Owner } from "@/server/middleware";
export { adminMe } from "./api/admin-me";
export { createOwner, resetOwner, type OwnerEnrolment } from "./server/owner-admin";
export {
  runOwnerScript,
  runOwnerCommand,
  type OwnerCliIo,
  type OwnerOps,
} from "./server/owner-cli";
// Test support for other features' integration tests (features import each other only through index.ts).
export { createTestOwner, signInTestOwner, type TestOwner } from "./testing/owner";
export { listAdminRoutes, assertAdminRoutesGuarded, type AdminRoute } from "./testing/admin-routes";
