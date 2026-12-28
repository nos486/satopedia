import { SectionPlaceholder, sectionPlaceholderMetadata } from "@/components/section-placeholder";

export const generateMetadata = () => sectionPlaceholderMetadata("polarization");

export default function PolarizationPage() {
  return <SectionPlaceholder section="polarization" />;
}
