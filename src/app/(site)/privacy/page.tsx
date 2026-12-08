import { LegalPage, legalMetadata } from "../_pages/legal-page";

export const generateMetadata = () => legalMetadata("privacy");

/** `/privacy` (PGS-090): Figma 1920 `2022:2057`, 1440 `2022:3365`, 768 `2022:4671`, 390 `2022:5929`. */
export default function PrivacyPage() {
  return <LegalPage pageKey="privacy" />;
}
