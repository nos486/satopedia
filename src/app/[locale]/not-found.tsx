import { useTranslations } from "next-intl";
import TextLayout from "./(text)/layout";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  const t = useTranslations();

  return (
    <TextLayout>
      <h1 className="text-3xl font-bold sm:text-4xl">{t("notFound.title")}</h1>
      <p className="mt-4 max-w-prose text-lg text-muted">{t("notFound.message")}</p>
      <Link href="/" className="mt-6 inline-block py-2 text-signal underline underline-offset-4">
        {t("notFound.backHome")}
      </Link>
    </TextLayout>
  );
}
