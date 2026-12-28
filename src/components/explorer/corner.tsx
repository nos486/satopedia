"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export const corner = {
  button:
    "pointer-events-auto flex min-h-12 cursor-pointer items-center gap-2 rounded-full border border-line bg-night/75 px-4 backdrop-blur-sm hover:border-ink aria-expanded:border-signal",
  round:
    "pointer-events-auto grid size-12 shrink-0 cursor-pointer place-items-center rounded-full border border-line bg-night/75 backdrop-blur-sm hover:border-ink",
};

export function Icon({ path, className = "size-5" }: { path: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`${className} shrink-0 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]`}>
      <path d={path} />
    </svg>
  );
}

/** A button that opens a small sheet below it. Escape and a click elsewhere close it. */
export function Menu({ label, children }: { label: string; children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!isOpen) return;
    const outside = (event: PointerEvent) => {
      if (!holder.current!.contains(event.target as Node)) setIsOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [isOpen]);

  return (
    <div ref={holder} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => setIsOpen(!isOpen)}
        className={`${corner.round} aria-expanded:border-signal`}
      >
        <Icon path="M4 7h16M4 12h16M4 17h16" />
      </button>
      <div
        id={id}
        hidden={!isOpen}
        className="pointer-events-auto absolute end-0 top-14 z-40 w-72 rounded-lg border border-line bg-night/95 p-3 shadow-xl shadow-night"
      >
        {children}
      </div>
    </div>
  );
}
