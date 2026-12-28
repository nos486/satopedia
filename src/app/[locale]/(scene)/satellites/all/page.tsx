import { getLocale } from "next-intl/server";
import { permanentRedirect } from "next/navigation";

/** This page is a part of the scene now. Old links lead there. */
export default async function EveryPage() {
  permanentRedirect(`/${await getLocale()}/satellites`);
}
