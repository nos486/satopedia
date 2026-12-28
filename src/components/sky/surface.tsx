"use client";

import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { SkyView, Target } from "./view";

/** Takes the visitor's drags, taps, wheel and keys, and passes them on to the scene. */
export function SceneSurface({
  viewRef,
  label,
  onPick,
  onTurn,
  onDrag,
  children,
}: {
  viewRef: React.RefObject<SkyView | null>;
  label: string;
  onPick: (target: Target | null) => void;
  onTurn: () => void;
  onDrag: () => void;
  children: React.ReactNode;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);

  useEffect(() => {
    // The wheel moves closer only with a modifier or a pinch, so that the page itself can still be scrolled.
    const element = surface.current!;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey && !event.altKey) return;
      event.preventDefault();
      viewRef.current?.zoom(Math.exp(event.deltaY * 0.004));
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [viewRef]);

  const at = (event: PointerEvent) => {
    const box = surface.current!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  function onPointerMove(event: PointerEvent) {
    const before = pointers.current.get(event.pointerId);
    const here = at(event);
    if (!before) {
      if (event.pointerType === "mouse") surface.current!.style.cursor = viewRef.current?.pick(here.x, here.y) ? "pointer" : "grab";
      return;
    }
    if (pointers.current.size === 2) {
      const other = [...pointers.current.entries()].find(([id]) => id !== event.pointerId)![1];
      const [was, is] = [before, here].map((p) => Math.hypot(p.x - other.x, p.y - other.y)) as [number, number];
      if (is > 0) viewRef.current?.zoom(was / is);
      moved.current += 10;
    } else {
      moved.current += Math.hypot(here.x - before.x, here.y - before.y);
      if (moved.current > 6) {
        onDrag();
        onTurn();
        viewRef.current?.drag(here.x - before.x, here.y - before.y);
      }
    }
    pointers.current.set(event.pointerId, here);
  }
  function onKeyDown(event: KeyboardEvent) {
    const view = viewRef.current;
    const turns: Record<string, [number, number]> = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] };
    const turn = turns[event.key];
    if (turn) view?.turn(...turn);
    else if (event.key === "+" || event.key === "=") view?.zoom(0.85);
    else if (event.key === "-") view?.zoom(1.18);
    else if (event.key === "Escape") onPick(null);
    else return;
    event.preventDefault();
    onTurn();
  }

  return (
    <div
      ref={surface}
      role="application"
      aria-label={label}
      tabIndex={0}
      className="absolute inset-0 cursor-grab touch-none select-none focus-visible:-outline-offset-4 active:cursor-grabbing"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        pointers.current.set(event.pointerId, at(event));
        if (pointers.current.size === 1) moved.current = 0;
      }}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => {
        const here = at(event);
        pointers.current.delete(event.pointerId);
        if (moved.current > 6) return;
        const picked = viewRef.current?.pick(here.x, here.y);
        if (picked) onPick(picked);
      }}
      onPointerCancel={(event) => pointers.current.delete(event.pointerId)}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>
  );
}
