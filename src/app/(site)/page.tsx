import { buildMetadata } from "@/features/seo";

export const generateMetadata = () => buildMetadata({ path: "/" });

export default function HomePage() {
  return <main />;
}
