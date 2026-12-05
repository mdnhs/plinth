import { Inter } from "next/font/google";

/** The Search Card is drawn in Inter 400..600 (Pin UI source); loaded only where the card is used. */
export const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--psearch-font",
  display: "swap",
});
