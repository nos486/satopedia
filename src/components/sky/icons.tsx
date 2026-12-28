export function EyeIcon({ isOpen }: { isOpen: boolean }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className="size-4 fill-none stroke-current" strokeWidth="1.6">
      <path d={isOpen ? "M1.5 10S4.500 4.500 10 4.500 18.500 10 18.500 10 15.500 15.500 10 15.500 1.500 10 1.500 10z" : "M1.500 9S4.500 13.500 10 13.500 18.500 9 18.500 9M4 12.500l-1.500 2M10 13.500V16M16 12.500l1.500 2"} />
      {isOpen && <circle cx="10" cy="10" r="2.500" className="fill-current" />}
    </svg>
  );
}

const PATHS = {
  passes: "M10 2.500v2M10 15.500v2M2.500 10h2M15.500 10h2M5 5l1 1M14 14l1 1M5 15l1-1M14 6l1-1M10 7.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5z",
  phone: "M6 2h8a1 1 0 011 1v14a1 1 0 01-1 1H6a1 1 0 01-1-1V3a1 1 0 011-1zM9 15.500h2",
  camera: "M3 6h3l1.500-2h5L14 6h3a1 1 0 011 1v8a1 1 0 01-1 1H3a1 1 0 01-1-1V7a1 1 0 011-1zM10 8a3 3 0 100 6 3 3 0 000-6z",
  time: "M10 2.500a7.500 7.500 0 100 15 7.500 7.500 0 000-15zM10 5.500V10l3 2",
  close: "M4 4l12 12M16 4L4 16",
} as const;

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className="size-5 shrink-0 fill-none stroke-current" strokeWidth="1.6">
      <path d={PATHS[name]} />
    </svg>
  );
}
