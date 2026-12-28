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

/** An arrow at the edge of the picture, toward something outside it, with how many degrees away that is. */
export function createPointer(holder: HTMLElement) {
  const arrow = document.createElement("div");
  arrow.className = "absolute top-1/2 left-1/2 -m-5 size-10 bg-signal [clip-path:polygon(50%_0,100%_100%,50%_72%,0_100%)]";
  const away = document.createElement("bdi");
  away.className = "absolute top-1/2 left-1/2 -mt-3 -ml-6 w-12 rounded-sm bg-night/80 text-center text-sm font-bold leading-6 text-signal";
  return {
    /** `angle` is clockwise from the top of the picture. Null takes the arrow away. */
    draw(angle: number | null, degrees: number, radius: number) {
      if (angle === null) {
        arrow.remove();
        away.remove();
        return;
      }
      if (!arrow.isConnected) {
        holder.appendChild(arrow);
        holder.appendChild(away);
      }
      const at = (distance: number) => `translate(${(Math.sin(angle) * distance).toFixed(1)}px, ${(-Math.cos(angle) * distance).toFixed(1)}px)`;
      arrow.style.transform = `${at(radius)} rotate(${angle.toFixed(3)}rad)`;
      away.style.transform = at(radius - 42);
      away.textContent = `${Math.round(degrees)}°`;
    },
  };
}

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
