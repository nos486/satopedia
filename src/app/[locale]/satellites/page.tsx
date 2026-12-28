import { SectionPlaceholder, sectionPlaceholderMetadata } from "@/components/section-placeholder";

export const generateMetadata = () => sectionPlaceholderMetadata("satellites");

export default function SatellitesPage() {
  return <SectionPlaceholder section="satellites" />;
}
