import { SectionPlaceholder, sectionPlaceholderMetadata } from "@/components/section-placeholder";

export const generateMetadata = () => sectionPlaceholderMetadata("learn");

export default function LearnPage() {
  return <SectionPlaceholder section="learn" />;
}
