"use client";

import { useTranslations } from "next-intl";
import type { Ref } from "react";
import { styles } from "../ui";

/** `id` is the catalogue number of a satellite whose real place is known. It need not have a page of its own. */
export type HintItem = { slug: string | null; id: number | null; name: string; about: string };

type Props = {
  ref: Ref<HTMLDivElement>;
  items: readonly HintItem[];
  /** Satellites there that are not named. */
  rest: number;
  onOpen: (slug: string | null, id: number | null) => void;
  onEnter: () => void;
  onLeave: () => void;
};

/** What a satellite or an orbit in the scene is, right beside it, and the way to everything about it. */
export function Hint({ ref, items, rest, onOpen, onEnter, onLeave }: Props) {
  const t = useTranslations("explorer");
  return (
    <div ref={ref} onPointerEnter={onEnter} onPointerLeave={onLeave} className="absolute top-0 left-0 z-20 w-60 pb-3 opacity-0">
      <ul className="rounded-lg border border-line bg-night/90 p-3 shadow-xl shadow-night backdrop-blur-sm">
        {items.map(({ slug, id, name, about }) => (
          <li key={slug ?? name} className="not-first:mt-3 not-first:border-t not-first:border-line not-first:pt-3">
            <p className="leading-snug font-bold">
              <bdi>{name}</bdi>
            </p>
            <p className="text-sm text-muted">{about}</p>
            {(slug !== null || id !== null) && (
              <button type="button" onClick={() => onOpen(slug, id)} className={`min-h-10 cursor-pointer text-sm ${styles.link}`}>
                {t("details")}
                <span className="sr-only"> {name}</span>
              </button>
            )}
          </li>
        ))}
        {rest > 0 && <li className="mt-2 text-sm text-muted">{t("rest", { count: rest.toLocaleString("en") })}</li>}
      </ul>
    </div>
  );
}
