"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Vector3, type Group } from "three";

/** Text in the page itself, kept above (or below) a point of the scene and sharp at every zoom. */
export function SceneLabel({
  position,
  text,
  gap = 0,
  below = false,
  bold = false,
}: {
  position: Vector3 | [number, number, number];
  text: string;
  /** Distance from the point in pixels. */
  gap?: number;
  below?: boolean;
  bold?: boolean;
}) {
  const anchor = useRef<Group>(null);
  const holder = useThree((state) => state.gl.domElement.parentElement);
  const invalidate = useThree((state) => state.invalidate);
  const element = useRef<HTMLElement>(null);
  const point = useMemo(() => new Vector3(), []);

  useEffect(() => {
    const label = document.createElement("bdi");
    label.className = `pointer-events-none absolute top-0 left-0 block rounded-sm bg-night/85 px-2 text-sm whitespace-nowrap ${bold ? "font-bold" : ""}`;
    label.textContent = text;
    holder?.appendChild(label);
    element.current = label;
    invalidate();
    return () => {
      label.remove();
      element.current = null;
    };
  }, [holder, text, bold, invalidate]);

  useFrame(({ camera, size }) => {
    if (!element.current) return;
    anchor.current!.getWorldPosition(point).project(camera);
    const x = ((point.x + 1) / 2) * size.width;
    const y = ((1 - point.y) / 2) * size.height + (below ? gap : -gap);
    element.current.style.transform = `translate(${x}px, ${y}px) translate(-50%, ${below ? "0" : "-100%"})`;
    element.current.style.visibility = point.z > 1 ? "hidden" : "visible";
  });

  return <group ref={anchor} position={position} />;
}
