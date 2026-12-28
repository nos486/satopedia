"use client";

import { Html, Line, OrbitControls } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { CatmullRomCurve3, Color, Object3D, Vector3, type InstancedMesh } from "three";
import { Stage } from "../scene/stage";

type Props = {
  /** Whether the vertical probe is the one in use. */
  vertical: boolean;
  highBand: boolean;
  /** C band LNBs have one oscillator, universal ones have two. */
  single: boolean;
  paused: boolean;
  labels: Record<"probes" | "amplifier" | "oscillator" | "mixer" | "cable", string>;
};

const ACTIVE = "#f0b23e";
const IDLE = "#5b6a72";
const BOARD = 0.03;

export default function LnbScene({ vertical, highBand, single, paused, labels }: Props) {
  const oscillator = new Vector3(single ? 0.95 : highBand ? 1.25 : 0.65, 0.12, 0.85);
  return (
    <Stage animated={!paused} camera={{ position: [-1.6, 3.1, 5.4], fov: 38 }}>
      <hemisphereLight args={["#ffffff", "#2b373e", 1.7]} />
      <directionalLight position={[-2, 5, 3]} intensity={2.2} />
      <group position={[-0.2, -0.2, 0]}>
        {/* The horn and its tube, cut open by being see-through. */}
        <mesh position={[-2.25, 0.2, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <cylinderGeometry args={[0.42, 0.8, 0.6, 48, 1, true]} />
          <meshStandardMaterial color="#ecebe4" side={2} transparent opacity={0.3} depthWrite={false} />
        </mesh>
        <mesh position={[-1.45, 0.2, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.42, 0.42, 1, 48, 1, true]} />
          <meshStandardMaterial color="#87949b" side={2} transparent opacity={0.35} depthWrite={false} />
        </mesh>
        <Probe at={[-1.6, 0.39, 0]} active={vertical} />
        <Probe at={[-1.25, 0.2, 0.19]} active={!vertical} lying />

        <mesh position={[0.65, -0.06, 0.1]}>
          <boxGeometry args={[3, 0.08, 2.1]} />
          <meshStandardMaterial color="#1f5a4c" roughness={0.8} />
        </mesh>
        <Chip at={[-0.2, 0]} size={[0.4, 0.34]} />
        <Chip at={[0.95, 0]} size={[0.44, 0.44]} />
        {single ? (
          <Can at={[0.95, 0.85]} active />
        ) : (
          <>
            <Can at={[0.65, 0.85]} active={!highBand} />
            <Can at={[1.25, 0.85]} active={highBand} />
          </>
        )}
        <mesh position={[2.35, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.13, 0.13, 0.5, 20]} />
          <meshStandardMaterial color="#d9c08a" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[3, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.08, 0.08, 0.9, 20]} />
          <meshStandardMaterial color="#ecebe4" />
        </mesh>

        <Trace points={[[0.03, BOARD, 0], [0.72, BOARD, 0]]} />
        <Trace points={[[1.18, BOARD, 0], [2.1, BOARD, 0]]} />
        <Trace points={[[oscillator.x, BOARD, 0.72], [0.95, BOARD, 0.45], [0.95, BOARD, 0.22]]} />
        <Flow vertical={vertical} paused={paused} />

        <Tag at={[-1.42, 0.78, 0]}>{labels.probes}</Tag>
        <Tag at={[-0.2, 0.3, 0]}>{labels.amplifier}</Tag>
        <Tag at={[0.95, 0.34, 0]}>{labels.mixer}</Tag>
        <Tag at={[oscillator.x, 0.42, 0.95]}>{labels.oscillator}</Tag>
        <Tag at={[2.75, 0.32, 0]}>{labels.cable}</Tag>
      </group>
      <OrbitControls enablePan={false} minDistance={3.5} maxDistance={9} />
    </Stage>
  );
}

function Probe({ at, active, lying = false }: { at: [number, number, number]; active: boolean; lying?: boolean }) {
  return (
    <mesh position={at} rotation={[lying ? Math.PI / 2 : 0, 0, 0]}>
      <cylinderGeometry args={[0.035, 0.035, 0.42, 14]} />
      <meshStandardMaterial color={active ? ACTIVE : IDLE} emissive={active ? ACTIVE : "#000000"} emissiveIntensity={0.6} />
    </mesh>
  );
}

function Chip({ at: [x, z], size: [width, depth] }: { at: [number, number]; size: [number, number] }) {
  return (
    <mesh position={[x, 0.06, z]}>
      <boxGeometry args={[width, 0.14, depth]} />
      <meshStandardMaterial color="#10181d" roughness={0.6} />
    </mesh>
  );
}

function Can({ at: [x, z], active }: { at: [number, number]; active: boolean }) {
  return (
    <mesh position={[x, 0.1, z]}>
      <cylinderGeometry args={[0.18, 0.18, 0.22, 28]} />
      <meshStandardMaterial
        color={active ? ACTIVE : IDLE}
        emissive={active ? ACTIVE : "#000000"}
        emissiveIntensity={0.35}
        roughness={0.4}
      />
    </mesh>
  );
}

const Trace = ({ points }: { points: [number, number, number][] }) => (
  <Line points={points} color="#d9c08a" lineWidth={2} />
);

const Tag = ({ at, children }: { at: [number, number, number]; children: string }) => (
  <Html position={at} zIndexRange={[5, 0]} className="pointer-events-none">
    <bdi className="absolute block -translate-x-1/2 -translate-y-full rounded-sm bg-night/85 px-2 text-sm whitespace-nowrap">
      {children}
    </bdi>
  </Html>
);

const DOTS = 26;
const RAW = new Color("#58b4d8");
const CONVERTED = new Color(ACTIVE);

/** Dots that travel the signal's way and change colour in the mixer, where the frequency changes. */
function Flow({ vertical, paused }: { vertical: boolean; paused: boolean }) {
  const mesh = useRef<InstancedMesh>(null);
  const time = useRef(0);
  const item = useMemo(() => new Object3D(), []);
  const curve = useMemo(
    () =>
      new CatmullRomCurve3(
        [
          [-3.3, 0.2, 0],
          [-2.3, 0.2, 0],
          vertical ? [-1.6, 0.25, 0] : [-1.25, 0.2, 0.05],
          [-0.75, 0.12, 0],
          [-0.2, 0.17, 0],
          [0.95, 0.17, 0],
          [2.1, 0.08, 0],
          [3.4, 0, 0],
        ].map((point) => new Vector3(...(point as [number, number, number]))),
      ),
    [vertical],
  );

  useFrame((_, delta) => {
    if (!paused) time.current += Math.min(delta, 0.1) * 0.12;
    for (let i = 0; i < DOTS; i++) {
      curve.getPointAt((i / DOTS + time.current) % 1, item.position);
      item.scale.setScalar(item.position.x < -0.2 ? 0.7 : 1.1); // the amplifier makes it stronger
      item.updateMatrix();
      mesh.current!.setMatrixAt(i, item.matrix);
      mesh.current!.setColorAt(i, item.position.x < 0.95 ? RAW : CONVERTED);
    }
    mesh.current!.instanceMatrix.needsUpdate = true;
    mesh.current!.instanceColor!.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, DOTS]} frustumCulled={false}>
      <sphereGeometry args={[0.045, 14, 10]} />
      <meshBasicMaterial />
    </instancedMesh>
  );
}
