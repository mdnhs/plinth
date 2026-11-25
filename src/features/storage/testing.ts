/**
 * Test-only entry of the storage feature: the in-memory fake driver (MED-006). Never imported by production code
 * (ESLint allows it only from test files) and not re-exported from index.ts, so it stays out of the server bundle.
 */
export { createFakeStorage, type FakeStorage } from "./server/fake-driver";
