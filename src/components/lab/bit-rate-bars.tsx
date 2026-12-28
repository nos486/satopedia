import { bitRateMbps, MODES, type Mode } from "@/lib/lnb";
import { Ltr } from "../ui";

const MODE_NAMES = Object.keys(MODES) as Mode[];
const MOST = Math.max(...MODE_NAMES.map((mode) => bitRateMbps(45000, mode)));

/** The same symbol rate in every mode. Each bar carries its number, so no axis is needed. */
export function BitRateBars({ label, symbolRate, chosen }: { label: string; symbolRate: number; chosen: Mode }) {
  return (
    <ul aria-label={label} dir="ltr" className="mt-4 space-y-2 text-sm">
      {MODE_NAMES.map((mode) => {
        const rate = bitRateMbps(symbolRate, mode);
        return (
          <li key={mode} className="grid grid-cols-[9.5rem_1fr] items-center gap-3">
            <span className={mode === chosen ? "font-bold" : "text-muted"}>{mode}</span>
            <span className="flex items-center gap-2">
              <span
                className={`h-4 rounded-e-sm ${mode === chosen ? "bg-signal" : "bg-earth"}`}
                style={{ width: `${(rate / MOST) * 85}%` }}
              />
              <Ltr>{rate.toFixed(1)}</Ltr>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
