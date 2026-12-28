"use client";

import { OrbitControls } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Group } from "three";
import { Stage } from "../scene/stage";
import { useReducedMotion } from "../scene/use-reduced-motion";
import { satelliteGeometry } from "./geometry";

export default function SatelliteModelScene() {
  const reducedMotion = useReducedMotion();
  return (
    <Stage animated={!reducedMotion} camera={{ position: [-0.95, 0.35, 0.85], fov: 40 }}>
      <hemisphereLight args={["#ffffff", "#2b373e", 1.6]} />
      <directionalLight position={[-3, 2, 4]} intensity={2.6} />
      <Model turning={!reducedMotion} />
      <OrbitControls enablePan={false} enableZoom={false} />
    </Stage>
  );
}

function Model({ turning }: { turning: boolean }) {
  const group = useRef<Group>(null);
  const geometry = useMemo(() => satelliteGeometry(), []);
  useFrame((_, delta) => {
    if (turning) group.current!.rotation.x += Math.min(delta, 0.1) * 0.25;
  });
  return (
    <group rotation={[0, 0, 0.25]}>
      <group ref={group} rotation={[1.2, 0, 0]}>
        <mesh geometry={geometry}>
          <meshStandardMaterial vertexColors roughness={0.55} metalness={0.25} />
        </mesh>
      </group>
    </group>
  );
}
