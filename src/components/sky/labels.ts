import type { Vec } from "@/lib/sky/directions";

export type Label = {
  key: string;
  text: string;
  direction: Vec;
  /** The most important ones get their place first. */
  weight: number;
  tone: "mark" | "quiet" | "wind" | "chosen";
  /** Distance from the point in pixels. */
  gap: number;
};

const TONES: Record<Label["tone"], string> = {
  chosen: "rounded-sm bg-signal px-2 font-bold text-night",
  mark: "rounded-sm bg-night/70 px-1.5 text-ink",
  quiet: "text-muted [text-shadow:0_0_6px_#0c1216]",
  wind: "font-bold text-ink [text-shadow:0_0_8px_#0c1216]",
};

/** Names in the page itself, on top of the picture. Names that would cover a more important one stay away. */
export function createLabels(holder: HTMLElement) {
  const shown = new Map<string, { element: HTMLElement; width: number; look: string }>();

  return {
    /** `head` and `foot` are the pixels that the controls cover. */
    draw(labels: Label[], project: (direction: Vec) => { x: number; y: number } | null, width: number, height: number, [head, foot]: [number, number]) {
      const taken: [number, number, number, number][] = [];
      const kept = new Set<string>();
      for (const label of labels.sort((a, b) => b.weight - a.weight)) {
        const point = project(label.direction);
        if (!point) continue;
        let entry = shown.get(label.key);
        const look = `${label.tone} ${label.text}`;
        if (entry?.look !== look) {
          entry?.element.remove();
          const element = document.createElement("bdi");
          element.className = `absolute top-0 left-0 block whitespace-nowrap text-sm leading-6 ${TONES[label.tone]}`;
          element.textContent = label.text;
          holder.appendChild(element);
          entry = { element, width: element.offsetWidth, look };
          shown.set(label.key, entry);
        }
        const half = entry.width / 2;
        const x = Math.min(width - half - 4, Math.max(half + 4, point.x));
        // Below the point where there is no room above it.
        const top = point.y - label.gap - 24 <= head && point.y > head - 24 ? point.y + label.gap : point.y - label.gap - 24;
        const isFree = top > head && Math.abs(x - point.x) < 30 && top < height - foot && taken.every(([l, t, r, b]) => x + half + 4 < l || x - half - 4 > r || top + 24 < t || top > b);
        if (!isFree) continue;
        taken.push([x - half, top, x + half, top + 24]);
        kept.add(label.key);
        entry.element.style.transform = `translate(${(x - half).toFixed(1)}px, ${top.toFixed(1)}px)`;
      }
      for (const [key, { element }] of shown) {
        if (kept.has(key)) continue;
        element.remove();
        shown.delete(key);
      }
    },
    clear() {
      for (const { element } of shown.values()) element.remove();
      shown.clear();
    },
  };
}
