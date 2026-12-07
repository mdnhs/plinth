import { LegalPage, legalMetadata } from "../_pages/legal-page";

export const generateMetadata = () => legalMetadata("terms");

/** `/terms` (PGS-090): Figma 1920 `2022:2139`, 1440 `2022:3447`, 768 `2022:4753`, 390 `2022:6011`. */
export default function TermsPage() {
  return <LegalPage pageKey="terms" />;
}
