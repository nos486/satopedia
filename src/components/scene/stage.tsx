"use client";

import { Canvas, useThree, type CanvasProps } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { PerspectiveCamera } from "three";

type Props = CanvasProps & {
  animated?: boolean;
  /** The narrowest shape, as width over height, that shows the whole scene. In a narrower frame the view widens. */
  minAspect?: number;
};

/** The canvas of every scene. It only draws when something changes, or while it is on screen if `animated`. */
export function Stage({ animated = false, minAspect, children, ...props }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setIsVisible(entry!.isIntersecting));
    observer.observe(holder.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={holder} className="absolute inset-0">
      <Canvas flat dpr={[1, 2]} frameloop={!isVisible ? "never" : animated ? "always" : "demand"} {...props}>
        {children}
        {minAspect && <FitWidth minAspect={minAspect} />}
      </Canvas>
    </div>
  );
}

function FitWidth({ minAspect }: { minAspect: number }) {
  const get = useThree((state) => state.get);
  const aspect = useThree((state) => state.size.width / state.size.height);
  const fullFov = useRef<number>(null);
  useEffect(() => {
    const { camera, invalidate } = get();
    if (!(camera instanceof PerspectiveCamera)) return;
    fullFov.current ??= camera.fov;
    const half = Math.tan((fullFov.current * Math.PI) / 360) * Math.max(1, minAspect / aspect);
    camera.fov = (Math.atan(half) * 360) / Math.PI;
    camera.updateProjectionMatrix();
    invalidate();
  }, [get, aspect, minAspect]);
  return null;
}
