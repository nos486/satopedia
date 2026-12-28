import { getLocale, getTranslations } from "next-intl/server";
import type { Article } from "@/server/public";
import type { Content } from "@/server/changes";
import { styles } from "./ui";

export const photoAddress = (name: string) => `/api/photos/${encodeURIComponent(name)}`;

/** The introduction from Wikipedia, in English when there is no Persian article. */
export async function ArticleText({ article, name }: { article: Article; name: string }) {
  const [t, locale] = await Promise.all([getTranslations("article"), getLocale()]);
  const language = locale === "fa" && article.textFa ? "fa" : "en";
  const [title, text] = language === "fa" ? [article.titleFa, article.textFa] : [article.titleEn, article.textEn];
  if (!title || !text) return null;
  return (
    <section>
      <h2 className="text-2xl font-bold">{t("title", { name })}</h2>
      {locale !== language && <p className="mt-2 text-sm text-muted">{t("englishOnly")}</p>}
      <div lang={language} dir={language === "fa" ? "rtl" : "ltr"} className="mt-3 max-w-prose space-y-4 text-lg">
        {text.split("\n").map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">
        {t("source")}{" "}
        <a
          href={`https://${language}.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(" ", "_"))}`}
          rel="noreferrer"
          className={styles.link}
        >
          <bdi>{title}</bdi>
        </a>{" "}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noreferrer" className={styles.link}>
          {t("licence")}
        </a>
      </p>
    </section>
  );
}

/** The admin's own picture, or else the one from Commons. */
function shownPhoto(article: Article | null, content: Content | null) {
  if (content?.photo) return { ...content, photo: content.photo, photoLicenceUrl: null, isUpload: true };
  if (!article?.photo || content?.hidePhoto) return null;
  return { ...article, photo: article.photo, isUpload: false };
}

export async function ArticlePhoto(props: { article: Article | null; content: Content | null; name: string }) {
  const t = await getTranslations("article");
  const { name } = props;
  const article = shownPhoto(props.article, props.content);
  if (!article) return null;
  return (
    <figure>
      {/* eslint-disable-next-line @next/next/no-img-element -- the site's own copy, already at the size that is shown */}
      <img src={photoAddress(article.photo)} alt={t("photo", { name })} className="max-h-[32rem] w-full bg-panel object-contain" />
      <figcaption className="mt-2 text-sm text-muted">
        {article.photoCredit && (
          <>
            <bdi>{t("photoBy", { author: article.photoCredit })}</bdi>{" "}
          </>
        )}
        {article.photoPage && (
          <>
            <a href={article.photoPage} rel="noreferrer" className={styles.link}>
              {t(article.isUpload ? "photoSource" : "photoFrom")}
            </a>{" "}
          </>
        )}
        {article.photoLicenceUrl ? (
          <a href={article.photoLicenceUrl} rel="noreferrer" className={styles.link}>
            <bdi>{article.photoLicence}</bdi>
          </a>
        ) : (
          <bdi>{article.photoLicence}</bdi>
        )}
      </figcaption>
    </figure>
  );
}

/** A description that an admin wrote. */
export function OwnText({ children }: { children: string }) {
  return <p className="max-w-prose text-lg whitespace-pre-line">{children}</p>;
}
