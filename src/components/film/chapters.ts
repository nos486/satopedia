/* Kept apart from the camera moves, so that the page can use it without downloading three.js. */

/** Seconds at which the camera starts or stops moving to the next chapter. */
export const TIMES = { zoomOut: 3.2, orbit: 8.2, dive: 11.6, signal: 15.2, end: 18.5 };
export const CHAPTERS = ["home", "orbit", "signal"] as const;
export type Chapter = (typeof CHAPTERS)[number];
export const CHAPTER_START: Record<Chapter, number> = { home: 0, orbit: TIMES.zoomOut, signal: TIMES.dive };
/** A moment at which each chapter makes a good still picture. */
export const CHAPTER_STILL: Record<Chapter, number> = { home: 0, orbit: 10, signal: TIMES.end };

/** The caption changes when the picture has changed, which is a little after the camera sets off. */
export function chapterAt(time: number): Chapter {
  if (time < TIMES.zoomOut + 1.6) return "home";
  return time < TIMES.dive + 1.6 ? "orbit" : "signal";
}

/**
 * Seconds of the way from space onto the roof of the visitor, and those in it at which the view from there begins
 * and ends to cover the scene, while the camera is still tilting up. The way back is the same, the other way around.
 */
export const LANDING = { seconds: 7, fadeFrom: 5.2, fadeTo: 6.4 };
