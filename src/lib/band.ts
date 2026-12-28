import type { BANDS } from "@/db/options";

/** The satellite TV band a downlink frequency belongs to, or null outside those bands. */
export function bandOf(frequencyMHz: number): (typeof BANDS)[number] | null {
  if (frequencyMHz >= 3400 && frequencyMHz <= 4800) return "C";
  if (frequencyMHz >= 10700 && frequencyMHz <= 12750) return "Ku";
  if (frequencyMHz >= 17300 && frequencyMHz <= 21200) return "Ka";
  return null;
}
