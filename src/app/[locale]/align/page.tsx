import { SectionPlaceholder, sectionPlaceholderMetadata } from "@/components/section-placeholder";

export const generateMetadata = () => sectionPlaceholderMetadata("align");

export default function AlignPage() {
  return <SectionPlaceholder section="align" />;
}
