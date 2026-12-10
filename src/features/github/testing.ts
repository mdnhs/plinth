/**
 * Test-only entry of the GitHub feature: the drawn calendar fixture of `34:251`. Never imported by production code
 * (ESLint allows it only from test files) and not re-exported from index.ts, so it stays out of the server bundle.
 */
export {
  FIGMA_FIRST_DATE,
  FIGMA_LAST_DATE,
  FIGMA_LEVEL_COLUMNS,
  FIGMA_LOGIN,
  FIGMA_TOTAL,
  figmaResponse,
} from "./__tests__/support/figma-calendar";
