import { Bricolage_Grotesque, Geist_Mono, Manrope } from "next/font/google";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  // Variable font; the Figma styles pin opsz 14 and wdth 100 via font-variation-settings.
  axes: ["opsz", "wdth"],
});

const manrope = Manrope({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const fonts = { bricolage, manrope, geistMono };

/** Class names that define the three font CSS variables; put them on `<html>`. */
export const fontVariables = [bricolage.variable, manrope.variable, geistMono.variable].join(" ");
