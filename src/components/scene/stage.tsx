"use client";

import { Canvas, type CanvasProps } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";

/** The canvas of every scene. It only draws when something changes, or while it is on screen if `animated`. */
export function Stage({ animated = false, ...props }: CanvasProps & { animated?: boolean }) {
  const holder = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setIsVisible(entry!.isIntersecting));
    observer.observe(holder.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={holder} className="absolute inset-0">
      <Canvas flat dpr={[1, 2]} frameloop={!isVisible ? "never" : animated ? "always" : "demand"} {...props} />
    </div>
  );
}
