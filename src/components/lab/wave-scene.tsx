"use client";

import { Line, OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, type LineSegments } from "three";
import type { Line2 } from "three/examples/jsm/lines/Line2.js";
import { Stage } from "../scene/stage";
import type { Wave } from "./polarization-lab";

const LENGTH = 5.4;
const START = -3.4;
const POINTS = 180;
const TURNS = 4;
const HEIGHT = 0.62;

const OPPOSITE: Record<Wave, Wave> = { V: "H", H: "V", R: "L", L: "R" };

/** The electric field at a phase: a line for the linear waves, a turning arrow for the circular ones. */
function field(wave: Wave, phase: number): [y: number, z: number] {
  const [a, b] = [HEIGHT * Math.cos(phase), HEIGHT * Math.sin(phase)];
  switch (wave) {
    case "V":
      return [a, 0];
    case "H":
      return [0, a];
    case "R":
      return [a, b];
    case "L":
      return [a, -b];
  }
}

export default function WaveScene(props: { wave: Wave; probeAngle: number; probe: "linear" | "circular"; paused: boolean }) {
  return (
    <Stage minAspect={1.75} animated={!props.paused} camera={{ position: [-3.6, 2.4, 6.2], fov: 38 }}>
      <hemisphereLight args={["#ffffff", "#2b373e", 1.7]} />
      <directionalLight position={[-3, 4, 4]} intensity={2.2} />
      <Line points={[[START, 0, 0], [START + LENGTH, 0, 0]]} color="#5b6a72" lineWidth={1} />
      <WaveLine wave={props.wave} paused={props.paused} />
      <WaveLine wave={OPPOSITE[props.wave]} paused={props.paused} faint />
      <Feed angle={props.probeAngle} probe={props.probe} />
      <OrbitControls enablePan={false} minDistance={3} maxDistance={11} />
    </Stage>
  );
}

function WaveLine({ wave, paused, faint = false }: { wave: Wave; paused: boolean; faint?: boolean }) {
  const line = useRef<Line2>(null);
  const spokes = useRef<LineSegments>(null);
  const phase = useRef(0);
  const invalidate = useThree((state) => state.invalidate);
  const start = useMemo(() => Array.from({ length: POINTS }, (_, i) => [i, 0, 0] as [number, number, number]), []);
  const positions = useMemo(() => new Float32Array(POINTS * 3), []);
  const spokeGeometry = useMemo(() => {
    const attribute = new BufferAttribute(new Float32Array((POINTS / 3) * 6), 3).setUsage(DynamicDrawUsage);
    return new BufferGeometry().setAttribute("position", attribute);
  }, []);
  useEffect(() => invalidate(), [wave, invalidate]);

  useFrame((_, delta) => {
    if (!paused) phase.current += Math.min(delta, 0.1) * 2.6;
    const spokePositions = spokes.current!.geometry.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < POINTS; i++) {
      const along = i / (POINTS - 1);
      const x = START + along * LENGTH;
      const [y, z] = field(wave, along * TURNS * 2 * Math.PI - phase.current);
      positions.set([x, y, z], i * 3);
      if (i % 3 === 0) {
        spokePositions.setXYZ((i / 3) * 2, x, 0, 0);
        spokePositions.setXYZ((i / 3) * 2 + 1, x, y, z);
      }
    }
    spokePositions.needsUpdate = true;
    line.current!.geometry.setPositions(positions);
    if (faint) line.current!.computeLineDistances();
  });

  const color = faint ? "#58b4d8" : "#f0b23e";
  return (
    <>
      <Line
        ref={line as never}
        points={start}
        color={color}
        lineWidth={faint ? 1.5 : 3.5}
        dashed={faint}
        dashSize={0.09}
        gapSize={0.07}
        transparent
        opacity={faint ? 0.75 : 1}
        frustumCulled={false}
      />
      <lineSegments ref={spokes} geometry={spokeGeometry} frustumCulled={false}>
        <lineBasicMaterial color={color} transparent opacity={faint ? 0.1 : 0.3} />
      </lineSegments>
    </>
  );
}

/** The mouth of the LNB with its probe. Angles are clockwise for someone who looks along with the wave. */
function Feed({ angle, probe }: { angle: number; probe: "linear" | "circular" }) {
  return (
    <group position={[START + LENGTH, 0, 0]} rotation={[(angle * Math.PI) / 180, 0, 0]}>
      <mesh position={[0.25, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.45, 0.85, 0.5, 48, 1, true]} />
        <meshStandardMaterial color="#ecebe4" side={2} transparent opacity={0.35} depthWrite={false} />
      </mesh>
      <mesh position={[0.8, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.45, 0.45, 0.6, 48, 1, true]} />
        <meshStandardMaterial color="#87949b" side={2} transparent opacity={0.45} depthWrite={false} />
      </mesh>
      <mesh position={[0.62, 0, 0]}>
        <cylinderGeometry args={[0.045, 0.045, 0.84, 16]} />
        <meshStandardMaterial color="#ffd27a" emissive="#f0b23e" emissiveIntensity={0.5} />
      </mesh>
      {probe === "circular" && (
        // The plate that turns a circular wave into a linear one stands at 45 degrees to the probe.
        <mesh position={[0.28, 0, 0]} rotation={[Math.PI / 4, 0, 0]}>
          <boxGeometry args={[0.5, 0.95, 0.04]} />
          <meshStandardMaterial color="#cfe6ee" transparent opacity={0.75} />
        </mesh>
      )}
      <mesh position={[1.35, -0.18, 0]}>
        <boxGeometry args={[0.6, 0.95, 0.5]} />
        <meshStandardMaterial color="#ecebe4" />
      </mesh>
      <mesh position={[1.35, 0.4, 0]}>
        <coneGeometry args={[0.1, 0.2, 20]} />
        <meshBasicMaterial color="#f0b23e" />
      </mesh>
    </group>
  );
}
