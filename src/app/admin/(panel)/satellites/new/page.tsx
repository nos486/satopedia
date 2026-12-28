import { SatelliteForm } from "@/admin/satellite-form";
import { text } from "@/admin/text";
import { PageTitle } from "@/admin/ui";
import { requireAdmin } from "@/server/session";

export default async function NewSatellitePage() {
  await requireAdmin();
  return (
    <>
      <PageTitle>{text.satellites.add}</PageTitle>
      <SatelliteForm satellite={null} />
    </>
  );
}
