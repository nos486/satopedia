"use client";

/** A moment in the reader's own time zone, which only their browser knows. */
export function LocalTime({ iso }: { iso: string }) {
  const formatted = new Intl.DateTimeFormat("fa-IR-u-nu-latn", { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(iso),
  );
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {formatted}
    </time>
  );
}
