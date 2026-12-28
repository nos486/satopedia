import Link from "next/link";
import { text } from "./text";
import { buttonClass } from "./ui";

export function Pagination({
  path,
  params,
  page,
  total,
  pageSize,
}: {
  path: string;
  params: Record<string, string>;
  page: number;
  total: number;
  pageSize: number;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1) return null;
  const href = (target: number) => `${path}?${new URLSearchParams({ ...params, page: String(target) })}`;
  return (
    <div className="mt-4 flex items-center gap-4">
      {page > 1 ? (
        <Link href={href(page - 1)} className={buttonClass.secondary}>
          {text.common.previous}
        </Link>
      ) : null}
      <span className="text-muted">{text.common.page(page, pages)}</span>
      {page < pages ? (
        <Link href={href(page + 1)} className={buttonClass.secondary}>
          {text.common.next}
        </Link>
      ) : null}
    </div>
  );
}

export type SearchParams = Record<string, string | string[] | undefined>;

export function readPage(params: SearchParams): number {
  const page = Number(params.page);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

/** The single-valued, non-empty parameters, without the page number. */
export function keepParams(params: SearchParams, names: string[]): Record<string, string> {
  return Object.fromEntries(
    names.flatMap((name) => {
      const value = params[name];
      return typeof value === "string" && value ? [[name, value]] : [];
    }),
  );
}
