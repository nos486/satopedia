import { bandOf } from "./band";

export const UNIVERSAL_SWITCH_MHZ = 11700;
/** The part of the cable's range that satellite receivers tune, in MHz. */
export const CABLE_RANGE = [950, 2150] as const;

export type LnbSetting = {
  type: "universal" | "c";
  localOscillatorMHz: number;
  /** Frequency on the cable. */
  cableMHz: number;
  volts: 13 | 18;
  /** Whether the 22 kHz tone is on, which chooses the high band. */
  tone: boolean;
};

export type Polarization = "H" | "V" | "L" | "R";

/** How the receiver sets the LNB for a transponder, or null when no common TV LNB covers the frequency. */
export function lnbSetting(frequencyMHz: number, polarization: Polarization): LnbSetting | null {
  const volts = polarization === "V" || polarization === "R" ? 13 : 18;
  const band = bandOf(frequencyMHz);
  if (band === "Ku") {
    const tone = frequencyMHz >= UNIVERSAL_SWITCH_MHZ;
    const localOscillatorMHz = tone ? 10600 : 9750;
    return { type: "universal", localOscillatorMHz, cableMHz: frequencyMHz - localOscillatorMHz, volts, tone };
  }
  if (band === "C" && frequencyMHz <= 4200) {
    // The C band oscillator is above the signal, so the band comes out reversed.
    return { type: "c", localOscillatorMHz: 5150, cableMHz: 5150 - frequencyMHz, volts, tone: false };
  }
  return null;
}

/** The DiSEqC 1.0 command that picks one of four inputs together with the polarization and band. */
export function diseqcCommand(port: 0 | 1 | 2 | 3, horizontal: boolean, highBand: boolean): string {
  const data = 0xf0 | (port << 2) | (horizontal ? 2 : 0) | (highBand ? 1 : 0);
  return `E0 10 38 ${data.toString(16).toUpperCase()}`;
}

/** Useful bits per symbol. DVB-S from EN 300 421, DVB-S2 from table 13 of EN 302 307 (normal frames, no pilots). */
export const MODES = {
  "DVB-S QPSK 3/4": (2 * 3 * 188) / (4 * 204),
  "DVB-S QPSK 5/6": (2 * 5 * 188) / (6 * 204),
  "DVB-S2 QPSK 3/4": 1.487473,
  "DVB-S2 8PSK 2/3": 1.980636,
  "DVB-S2 8PSK 3/4": 2.228124,
  "DVB-S2 8PSK 5/6": 2.478562,
} as const;
export type Mode = keyof typeof MODES;

export const bitRateMbps = (symbolRateKs: number, mode: Mode) => (symbolRateKs * MODES[mode]) / 1000;
