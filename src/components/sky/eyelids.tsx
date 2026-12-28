"use client";

import { useEffect, useRef } from "react";

/** Two eyelids that open, close halfway once, and open for good. */
const OPENING = [
  { at: 0, open: 0 },
  { at: 0.28, open: 0.34, easing: "ease-in" },
  { at: 0.42, open: 0.1, easing: "ease-out" },
  { at: 1, open: 1 },
];

export function Eyelids({ isOpen, still }: { isOpen: boolean; still: boolean }) {
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const lids = [
      [top.current!, -1],
      [bottom.current!, 1],
    ] as const;
    for (const [lid, side] of lids) {
      if (still) {
        lid.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: "forwards" });
        continue;
      }
      lid.animate(
        OPENING.map(({ at, open, easing }) => ({ offset: at, easing: easing ?? "ease-in-out", transform: `translateY(${side * open * 105}%)` })),
        { duration: 2600, fill: "forwards" },
      );
    }
  }, [isOpen, still]);

  const lid = "absolute -inset-x-1/4 bg-night shadow-[0_0_3rem_1.5rem_var(--color-night)]";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div ref={top} className={`${lid} -top-[4%] h-[62%] rounded-b-[50%_30%]`} />
      <div ref={bottom} className={`${lid} -bottom-[4%] h-[62%] rounded-t-[50%_30%]`} />
    </div>
  );
}
