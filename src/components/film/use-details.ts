import { useEffect, useState } from "react";
import type { SatelliteDetails } from "@/lib/satellites";

const known = new Map<string, SatelliteDetails>();

/** The details of a satellite, downloaded when it is first chosen. */
export function useDetails(slug: string | null): SatelliteDetails | "loading" | "failed" {
  const [answer, setAnswer] = useState<{ slug: string; details: SatelliteDetails | "failed" } | null>(null);
  useEffect(() => {
    if (!slug || known.has(slug)) return;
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
  }, [slug]);
  return (slug && known.get(slug)) || (answer?.slug === slug ? answer.details : "loading");
}
