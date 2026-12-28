"use client";

import { Line, OrbitControls } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Quaternion, Vector3 } from "three";
import type { Pose } from "@/lib/signal";
import { satelliteGeometry } from "../globe/geometry";
import { Stage } from "../scene/stage";
import { TextSprite } from "../scene/text-sprite";

const rad = Math.PI / 180;
const FOCUS = 0.62;
const DISH_RADIUS = 0.5;
/** The reflector is the upper part of a larger bowl, so that the LNB stays out of the way of the signal. */
const DISH_CENTRE = 0.56;
const HEAD_HEIGHT = 1.15;

/** The unit vector for a direction in the sky; north is -z and east is +x. */
const toward = ({ azimuth, elevation }: Pick<Pose, "azimuth" | "elevation">) =>
  new Vector3(
    Math.sin(azimuth * rad) * Math.cos(elevation * rad),
    Math.sin(elevation * rad),
    -Math.cos(azimuth * rad) * Math.cos(elevation * rad),
  );

type Props = {
  pose: Pose;
  /** Shows the satellite in the sky; hidden while practising. */
  target: Pose | null;
  signal: number;
  winds: Record<"n" | "e" | "s" | "w", string>;
  onTurn: ((azimuth: number, elevation: number) => void) | null;
};

export default function DishScene({ pose, target, signal, winds, onTurn }: Props) {
  // The view starts behind the dish and well to the side, where the LNB shows too, and then stays where the visitor puts it.
  const camera = useMemo(() => {
    const behind = toward({ azimuth: (target ?? pose).azimuth + 180 - 72, elevation: 0 }).multiplyScalar(5.7);
    return { position: [behind.x, 2.4, behind.z] as [number, number, number], fov: 42 };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the first view
  }, []);

  return (
    <Stage camera={camera} minAspect={1.1}>
      <hemisphereLight args={["#ffffff", "#5b6a72", 2.1]} />
      <directionalLight position={[3, 5, 2]} intensity={2.2} />
      <Ground winds={winds} />
      <Dish pose={pose} signal={signal} onTurn={onTurn} />
      {target && <Target direction={toward(target)} />}
      <OrbitControls
        makeDefault
        enablePan={false}
        target={[0, 1.3, 0]}
        minDistance={2}
        maxDistance={9}
        maxPolarAngle={Math.PI / 2 - 0.03}
      />
    </Stage>
  );
}

function Ground({ winds }: { winds: Props["winds"] }) {
  const ticks = useMemo(() => {
    const points = Array.from({ length: 72 }, (_, i) => i * 5).flatMap((azimuth) => {
      const direction = toward({ azimuth, elevation: 0 });
      return [direction.clone().multiplyScalar(azimuth % 45 === 0 ? 1.4 : 1.52), direction.multiplyScalar(1.62)];
    });
    return new BufferGeometry().setFromPoints(points).translate(0, 0.004, 0);
  }, []);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.75, 72]} />
        <meshBasicMaterial color="#1d2a31" />
      </mesh>
      <lineSegments geometry={ticks}>
        <lineBasicMaterial color="#a3afb4" />
      </lineSegments>
      {(["n", "e", "s", "w"] as const).map((wind, i) => {
        const at = toward({ azimuth: i * 90, elevation: 0 }).multiplyScalar(1.95);
        return (
          <TextSprite
            key={wind}
            text={winds[wind]}
            size={0.17}
            position={[at.x, 0.1, at.z]}
            color={wind === "n" ? "#f0b23e" : "#ecebe4"}
          />
        );
      })}
    </>
  );
}

/** A round cut from a paraboloid whose axis points along -z, with its focus on that axis. */
function reflectorGeometry(): BufferGeometry {
  const [rings, slices] = [16, 56];
  const positions: number[] = [];
  const indices: number[] = [];
  for (let ring = 0; ring <= rings; ring++) {
    for (let slice = 0; slice <= slices; slice++) {
      const angle = (slice / slices) * 2 * Math.PI;
      const x = DISH_RADIUS * (ring / rings) * Math.cos(angle);
      const y = DISH_CENTRE + DISH_RADIUS * (ring / rings) * Math.sin(angle);
      positions.push(x, y, -(x * x + y * y) / (4 * FOCUS));
      if (ring < rings && slice < slices) {
        const a = ring * (slices + 1) + slice;
        indices.push(a, a + slices + 1, a + 1, a + 1, a + slices + 1, a + slices + 2);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const surface = (y: number) => new Vector3(0, y, -(y * y) / (4 * FOCUS));

function Dish({ pose, signal, onTurn }: Pick<Props, "pose" | "signal" | "onTurn">) {
  const reflector = useMemo(() => reflectorGeometry(), []);
  // The head turns around the middle of the plate, which is where a real mount holds it.
  const centre = useMemo(() => surface(DISH_CENTRE), []);
  const drag = useDrag(onTurn);
  const lit = signal > 0.02 ? "#f0b23e" : "#5b6a72";

  return (
    <>
      <mesh position={[0, HEAD_HEIGHT / 2, 0]}>
        <cylinderGeometry args={[0.035, 0.035, HEAD_HEIGHT, 20]} />
        <meshStandardMaterial color="#87949b" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.2, 0.22, 0.04, 28]} />
        <meshStandardMaterial color="#5b6a72" />
      </mesh>
      <group position={[0, HEAD_HEIGHT, 0]} rotation={[0, -pose.azimuth * rad, 0]}>
        <mesh>
          <boxGeometry args={[0.11, 0.16, 0.11]} />
          <meshStandardMaterial color="#5b6a72" />
        </mesh>
        <group rotation={[pose.elevation * rad, 0, 0]} {...drag}>
          <group position={[-centre.x, -centre.y, -centre.z - 0.1]}>
            <mesh geometry={reflector}>
              <meshStandardMaterial color="#e4e2d8" side={DoubleSide} roughness={0.7} />
            </mesh>
            <Arm />
            <Lnb skew={pose.skew} />
            {/* The signal comes in parallel and the bowl sends it to the LNB. */}
            {[-0.32, 0, 0.32].map((shift) => {
              const hit = surface(DISH_CENTRE + shift);
              return (
                <Line
                  key={shift}
                  points={[[0, hit.y, -2.1], hit, [0, 0, -FOCUS + 0.03]]}
                  color={lit}
                  lineWidth={1.5}
                  transparent
                  opacity={0.25 + signal * 0.6}
                />
              );
            })}
          </group>
        </group>
      </group>
    </>
  );
}

function Rod({ from, to, radius, color }: { from: Vector3; to: Vector3; radius: number; color: string }) {
  const { middle, length, turn } = useMemo(() => {
    const path = to.clone().sub(from);
    return {
      middle: from.clone().addScaledVector(path, 0.5),
      length: path.length(),
      turn: new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), path.normalize()),
    };
  }, [from, to]);
  return (
    <mesh position={middle} quaternion={turn}>
      <cylinderGeometry args={[radius, radius, length, 14]} />
      <meshStandardMaterial color={color} roughness={0.5} metalness={0.3} />
    </mesh>
  );
}

const BOTTOM = surface(DISH_CENTRE - DISH_RADIUS).add(new Vector3(0, -0.01, 0.02));
const ELBOW = new Vector3(0, -0.1, -FOCUS + 0.02);

const Arm = () => <Rod from={BOTTOM} to={ELBOW} radius={0.018} color="#87949b" />;

/** Looks at the middle of the bowl. Seen from behind the dish, positive skew turns it clockwise. */
function Lnb({ skew }: { skew: number }) {
  const facing = useMemo(() => {
    const away = new Vector3(0, 0, -FOCUS).sub(surface(DISH_CENTRE)).normalize();
    return new Quaternion().setFromUnitVectors(new Vector3(0, 0, -1), away);
  }, []);
  return (
    <group position={[0, 0, -FOCUS]} quaternion={facing}>
      {/* Turning by -skew around +z is turning clockwise for someone who looks along -z. */}
      <group rotation={[0, 0, -skew * rad]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.065, 0.05, 0.08, 28]} />
          <meshStandardMaterial color="#ecebe4" />
        </mesh>
        <mesh position={[0, 0, -0.1]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 0.14, 24]} />
          <meshStandardMaterial color="#87949b" />
        </mesh>
        <mesh position={[0, -0.07, -0.13]}>
          <boxGeometry args={[0.09, 0.15, 0.07]} />
          <meshStandardMaterial color="#ecebe4" />
        </mesh>
        <mesh position={[0, -0.17, -0.13]}>
          <cylinderGeometry args={[0.014, 0.014, 0.06, 12]} />
          <meshStandardMaterial color="#d9c08a" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.045, -0.13]}>
          <coneGeometry args={[0.022, 0.05, 12]} />
          <meshBasicMaterial color="#f0b23e" />
        </mesh>
      </group>
    </group>
  );
}

function Target({ direction }: { direction: Vector3 }) {
  const geometry = useMemo(() => satelliteGeometry(), []);
  const at = direction.clone().multiplyScalar(2.1).add(new Vector3(0, HEAD_HEIGHT, 0));
  return (
    <mesh geometry={geometry} position={at} scale={0.6} onUpdate={(mesh) => mesh.lookAt(0, HEAD_HEIGHT, 0)}>
      <meshLambertMaterial vertexColors />
    </mesh>
  );
}

/** Dragging the dish itself turns it; dragging anything else turns the view. */
function useDrag(onTurn: Props["onTurn"]) {
  const get = useThree((state) => state.get);
  const canvas = useThree((state) => state.gl.domElement);
  const release = useRef<(() => void) | null>(null);
  useEffect(() => () => release.current?.(), []);

  if (!onTurn) return {};
  return {
    onPointerOver: () => void canvas.style.setProperty("cursor", "grab"),
    onPointerOut: () => void canvas.style.removeProperty("cursor"),
    onPointerDown: (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation();
      const controls = get().controls as unknown as { enabled: boolean } | null;
      if (controls) controls.enabled = false;
      let { clientX: x, clientY: y } = event.nativeEvent;
      const move = (next: PointerEvent) => {
        onTurn((next.clientX - x) * 0.3, (y - next.clientY) * 0.3);
        x = next.clientX;
        y = next.clientY;
      };
      const end = () => {
        if (controls) controls.enabled = true;
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
        release.current = null;
      };
      release.current?.();
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
      release.current = end;
    },
  };
}
