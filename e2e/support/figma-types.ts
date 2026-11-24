// The types live in src/shared/lib so component `*.figma.ts` files can import them inside the app's
// boundaries; e2e code imports them from here.
export type {
  ComponentFigma,
  ShadowName,
  TextStyleName,
  TokenName,
} from "../../src/shared/lib/figma-types";
