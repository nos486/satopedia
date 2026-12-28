import { useEffect, useState } from "react";
import type { SatelliteDetails } from "@/lib/satellites";

const known = new Map<string, SatelliteDetails>();

/** Everything about a satellite: from the page that was opened with it, or downloaded when it is first chosen. */
export function useDetails(slug: string | null, opened: SatelliteDetails | null): SatelliteDetails | "loading" | "failed" {
  const [answer, setAnswer] = useState<{ slug: string; details: SatelliteDetails | "failed" } | null>(null);
  const isOpened = slug !== null && opened?.slug === slug;
  useEffect(() => {
    if (!slug || isOpened || known.has(slug)) return;
    const request = new AbortController();
    fetch(`/api/satellites/${encodeURIComponent(slug)}`, { signal: request.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const details = (await response.json()) as SatelliteDetails;
        known.set(slug, details);
        setAnswer({ slug, details });
      })
      .catch(() => {
        if (!request.signal.aborted) setAnswer({ slug, details: "failed" });
      });
    return () => request.abort();
  }, [slug, isOpened]);
  if (isOpened) return opened!;
  return (slug && known.get(slug)) || (answer?.slug === slug ? answer.details : "loading");
}
