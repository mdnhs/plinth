import type { Metadata } from "next";
import "./globals.css";
import { fontVariables } from "@/shared/lib/fonts";
import { cn } from "@/shared/lib/utils";

export const metadata: Metadata = {
  title: "Plinth",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={cn("font-sans antialiased", fontVariables)}>
      <body>{children}</body>
    </html>
  );
}
