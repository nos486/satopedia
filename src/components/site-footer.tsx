import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export function SiteFooter() {
  const t = useTranslations("footer");
  return (
    <footer className="border-t border-line print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-1 px-4 py-6 text-sm text-muted sm:px-6">
        <p>{t("privacy")}</p>
        <Link href="/sources" className="py-2 underline underline-offset-4 hover:text-ink">
          {t("sources")}
        </Link>
      </div>
    </footer>
  );
}
