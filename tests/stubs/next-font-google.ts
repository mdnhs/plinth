// Vitest stand-in for next/font/google. next/font is a compile-time loader (Next's SWC transform); as a plain module
// its loaders are not functions, so any module that loads a face (the Search Card's Inter) would fail to import in
// tests. Components only need the class names here. Aliased in vitest.config.mts for every project.
type FontResult = { className: string; variable: string; style: { fontFamily: string } };
const loader = (): FontResult => ({
  className: "font",
  variable: "font-variable",
  style: { fontFamily: "font" },
});

export const Inter = loader;
export const Manrope = loader;
export const Bricolage_Grotesque = loader;
export const Geist_Mono = loader;
