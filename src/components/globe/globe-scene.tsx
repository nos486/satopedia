"use client";

import { Line, OrbitControls, useTexture } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  MathUtils,
  Object3D,
  Raycaster,
  Sphere,
  Spherical,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type InstancedMesh,
} from "three";
import { formatPosition } from "@/lib/format";
import { ORBIT_RADIUS } from "@/lib/look";
import type { PositionGroup } from "@/lib/satellites";
import { SceneLabel } from "../scene/scene-label";
import { Stage } from "../scene/stage";
import { TextSprite } from "../scene/text-sprite";
import { useReducedMotion } from "../scene/use-reduced-motion";
import { inOrbit, isBehindEarth, onGlobe, satelliteGeometry } from "./geometry";

export type GlobeGroup = PositionGroup<{ slug: string }> & { isUp: boolean };
type Point = { lat: number; lon: number };

type Props = {
  groups: GlobeGroup[];
  place: (Point & { label: string }) | null;
  selected: { position: number; label: string; isUp: boolean } | null;
  onPickPosition: (position: number) => void;
  onPickPoint: (point: Point) => void;
};

const SATELLITE_SIZE = 0.42;

export default function GlobeScene({ groups, place, selected, onPickPosition, onPickPoint }: Props) {
  return (
    <Stage camera={{ position: [6, 5, -10], fov: 38, near: 0.1, far: 120 }}>
      <hemisphereLight args={["#ffffff", "#3a4a54", 2.2]} />
      <directionalLight position={[5, 6, 8]} intensity={2} />
      <Stars />
      <Earth />
      <Belt />
      <Satellites groups={groups} selected={selected?.position ?? null} />
      {place && <Sightlines place={place} groups={groups} selected={selected} />}
      {selected && (
        <SceneLabel position={inOrbit(selected.position)} text={selected.label} gap={24} bold />
      )}
      <Picker groups={groups} onPickPosition={onPickPosition} onPickPoint={onPickPoint} />
      <OrbitControls makeDefault enablePan={false} minDistance={1.7} maxDistance={30} rotateSpeed={0.5} />
      <CameraRig place={place} selected={selected?.position ?? null} />
    </Stage>
  );
}

const earthShader = {
  vertexShader: `
    varying vec2 vUv;
    varying float vFacing;
    void main() {
      vUv = uv;
      vec4 view = modelViewMatrix * vec4(position, 1.0);
      vFacing = dot(normalize(normalMatrix * normal), normalize(-view.xyz));
      gl_Position = projectionMatrix * view;
    }`,
  fragmentShader: `
    uniform sampler2D map;
    varying vec2 vUv;
    varying float vFacing;
    void main() {
      vec3 ground = texture2D(map, vUv).rgb * mix(0.35, 1.25, smoothstep(0.0, 0.8, vFacing));
      vec3 air = vec3(0.10, 0.32, 0.45) * pow(1.0 - vFacing, 2.5);
      gl_FragColor = vec4(ground + air, 1.0);
      #include <colorspace_fragment>
    }`,
};

const airShader = {
  vertexShader: `
    varying float vFacing;
    void main() {
      vec4 view = modelViewMatrix * vec4(position, 1.0);
      vFacing = dot(normalize(normalMatrix * normal), normalize(view.xyz));
      gl_Position = projectionMatrix * view;
    }`,
  fragmentShader: `
    varying float vFacing;
    void main() {
      gl_FragColor = vec4(0.25, 0.62, 0.8, 1.0) * pow(clamp(vFacing, 0.0, 1.0), 3.0) * 1.1;
    }`,
};

function Earth() {
  const anisotropy = useThree((state) => state.gl.capabilities.getMaxAnisotropy());
  const isLarge = useThree((state) => state.size.width * state.viewport.dpr > 1100);
  const texture = useTexture(isLarge ? "/earth/earth-4096.webp" : "/earth/earth-2048.webp", (map) => {
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = Math.min(8, anisotropy);
  });
  const uniforms = useMemo(() => ({ map: { value: texture } }), [texture]);
  return (
    <>
      <mesh>
        <sphereGeometry args={[1, 96, 64]} />
        <shaderMaterial args={[{ ...earthShader, uniforms }]} />
      </mesh>
      <mesh scale={1.12}>
        <sphereGeometry args={[1, 64, 48]} />
        <shaderMaterial args={[airShader]} side={BackSide} blending={AdditiveBlending} transparent depthWrite={false} />
      </mesh>
    </>
  );
}

const lines = (points: Vector3[]) => new BufferGeometry().setFromPoints(points);

function Belt() {
  const { ring, ticks } = useMemo(
    () => ({
      ring: lines(Array.from({ length: 361 }, (_, degrees) => inOrbit(degrees))),
      ticks: lines(
        Array.from({ length: 36 }, (_, i) => i * 10).flatMap((degrees) => [
          onGlobe(0, degrees, ORBIT_RADIUS + 0.22),
          onGlobe(0, degrees, ORBIT_RADIUS + (degrees % 30 === 0 ? 0.55 : 0.36)),
        ]),
      ),
    }),
    [],
  );
  return (
    <>
      <lineLoop geometry={ring}>
        <lineBasicMaterial color="#f0b23e" transparent opacity={0.45} />
      </lineLoop>
      <lineSegments geometry={ticks}>
        <lineBasicMaterial color="#a3afb4" transparent opacity={0.5} />
      </lineSegments>
      {Array.from({ length: 12 }, (_, i) => i * 30 - 150).map((degrees) => (
        <TextSprite
          key={degrees}
          text={Math.abs(degrees) === 180 ? "180°" : formatPosition(degrees)}
          size={0.24}
          position={onGlobe(0, degrees, ORBIT_RADIUS + 0.95).toArray()}
        />
      ))}
    </>
  );
}

function Satellites({ groups, selected }: { groups: GlobeGroup[]; selected: number | null }) {
  const mesh = useRef<InstancedMesh>(null);
  const invalidate = useThree((state) => state.invalidate);
  const geometry = useMemo(() => satelliteGeometry(), []);
  const count = groups.reduce((sum, group) => sum + group.satellites.length, 0);

  useLayoutEffect(() => {
    const instances = mesh.current;
    if (!instances) return;
    const item = new Object3D();
    const color = new Color();
    let index = 0;
    for (const { position, satellites, isUp } of groups) {
      const isSelected = position === selected;
      satellites.forEach((_, i) => {
        // Neighbours in one position are really tens of kilometres apart. Here they are fanned out to be seen.
        const row = (i % 3) - (Math.min(satellites.length, 3) - 1) / 2;
        item.position.copy(onGlobe(0, position, ORBIT_RADIUS + Math.floor(i / 3) * 0.14));
        item.position.y += row * SATELLITE_SIZE * 0.95;
        item.rotation.set(0, (position * Math.PI) / 180, 0);
        item.scale.setScalar(SATELLITE_SIZE * (isSelected ? 1.7 : 1));
        item.updateMatrix();
        instances.setMatrixAt(index, item.matrix);
        instances.setColorAt(index, color.set(isSelected ? "#ffd27a" : isUp ? "#ffffff" : "#4a555c"));
        index++;
      });
    }
    instances.instanceMatrix.needsUpdate = true;
    if (instances.instanceColor) instances.instanceColor.needsUpdate = true;
    invalidate();
  }, [groups, selected, invalidate]);

  if (count === 0) return null;
  return (
    <instancedMesh key={count} ref={mesh} args={[geometry, undefined, count]} frustumCulled={false}>
      <meshLambertMaterial vertexColors />
    </instancedMesh>
  );
}

function Sightlines({ place, groups, selected }: Pick<Props, "groups" | "selected"> & { place: Point & { label: string } }) {
  const from = useMemo(() => onGlobe(place.lat, place.lon, 1.004), [place.lat, place.lon]);
  const rays = useMemo(
    () => lines(groups.filter((group) => group.isUp).flatMap((group) => [from, inOrbit(group.position)])),
    [groups, from],
  );
  useEffect(() => () => rays.dispose(), [rays]);
  return (
    <>
      <lineSegments geometry={rays}>
        <lineBasicMaterial color="#f0b23e" transparent opacity={selected ? 0.1 : 0.2} depthWrite={false} />
      </lineSegments>
      {selected?.isUp && <Line points={[from, inOrbit(selected.position)]} color="#f0b23e" lineWidth={2.5} />}
      <mesh position={from}>
        <sphereGeometry args={[0.022, 20, 14]} />
        <meshBasicMaterial color="#f0b23e" />
      </mesh>
      <SceneLabel position={from} text={place.label} gap={8} below bold />
    </>
  );
}

/** Small targets and fingers do not go together, so a tap takes the satellite nearest to it on screen. */
function Picker({ groups, onPickPosition, onPickPoint }: Pick<Props, "groups" | "onPickPosition" | "onPickPoint">) {
  const canvas = useThree((state) => state.gl.domElement);
  const get = useThree((state) => state.get);

  useEffect(() => {
    let start: { x: number; y: number } | null = null;

    const down = (event: PointerEvent) => {
      start = event.isPrimary ? { x: event.clientX, y: event.clientY } : null;
    };
    const up = (event: PointerEvent) => {
      if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) return;
      start = null;
      const { camera } = get();
      const box = canvas.getBoundingClientRect();
      const [px, py] = [event.clientX - box.left, event.clientY - box.top];

      let nearest: { position: number; distance: number } | null = null;
      for (const { position } of groups) {
        const point = inOrbit(position);
        if (isBehindEarth(camera.position, point)) continue;
        const screen = point.project(camera);
        if (screen.z > 1) continue;
        const distance = Math.hypot(((screen.x + 1) / 2) * box.width - px, ((1 - screen.y) / 2) * box.height - py);
        if (distance < (nearest?.distance ?? 28)) nearest = { position, distance };
      }
      if (nearest) return onPickPosition(nearest.position);

      const ray = new Raycaster();
      ray.setFromCamera(new Vector2((px / box.width) * 2 - 1, 1 - (py / box.height) * 2), camera);
      const hit = ray.ray.intersectSphere(new Sphere(new Vector3(), 1), new Vector3());
      if (hit) {
        onPickPoint({
          lat: MathUtils.radToDeg(Math.asin(hit.y)),
          lon: MathUtils.radToDeg(Math.atan2(-hit.z, hit.x)),
        });
      }
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointerup", up);
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointerup", up);
    };
  }, [canvas, get, groups, onPickPosition, onPickPoint]);
  return null;
}

type View = { target: Vector3; direction: Spherical; radius: number };

/** The view for a place and a satellite: from beside the line between them, so that it is not seen end on. */
function viewOf(place: Point | null, selected: number | null, aspect: number): View {
  // A narrow screen needs more distance to hold the same width.
  const widen = Math.max(1, 1.15 / aspect);
  if (!place && selected === null) {
    const direction = new Spherical().setFromVector3(onGlobe(24, 80));
    return { target: new Vector3(), direction, radius: 13.5 * widen };
  }
  const start = place?.lon ?? selected!;
  const between = selected === null ? 0 : MathUtils.euclideanModulo(selected - start + 180, 360) - 180;
  const side = between > 0 ? -1 : 1;
  const above = place && place.lat < 0 ? -1 : 1;
  const focus = start + between * 0.6;
  return {
    target: onGlobe(0, focus, 3.4),
    direction: new Spherical().setFromVector3(onGlobe(22 * above, focus + side * 54)),
    radius: 10 * widen,
  };
}

type Controls = EventTarget & { target: Vector3 };

/** Turns to the place and the chosen satellite. The visitor's own hand always wins. */
function CameraRig({ place, selected }: { place: Point | null; selected: number | null }) {
  const reducedMotion = useReducedMotion();
  const invalidate = useThree((state) => state.invalidate);
  const controls = useThree((state) => state.controls) as unknown as Controls | null;
  const aspect = useThree((state) => state.size.width / state.size.height);
  const goal = useRef<View | null>(null);
  const [lat, lon] = [place?.lat ?? null, place?.lon ?? null];

  useEffect(() => {
    goal.current = viewOf(lat === null || lon === null ? null : { lat, lon }, selected, aspect);
    invalidate();
  }, [lat, lon, selected, aspect, invalidate]);

  useEffect(() => {
    const stop = () => void (goal.current = null);
    controls?.addEventListener("start", stop);
    return () => controls?.removeEventListener("start", stop);
  }, [controls]);

  useFrame((state, delta) => {
    const { target } = (state.controls as unknown as Controls | null) ?? {};
    if (!goal.current || !target) return;
    const { camera } = state;
    const { direction, radius } = goal.current;
    const now = new Spherical().setFromVector3(camera.position.clone().sub(target));
    const step = reducedMotion ? 1 : 1 - Math.exp(-4 * Math.min(delta, 0.05));
    const turn = MathUtils.euclideanModulo(direction.theta - now.theta + Math.PI, 2 * Math.PI) - Math.PI;
    const left = Math.abs(turn) + Math.abs(direction.phi - now.phi) + target.distanceTo(goal.current.target);
    target.lerp(goal.current.target, step);
    now.theta += turn * step;
    now.phi += (direction.phi - now.phi) * step;
    now.radius += (radius - now.radius) * step;
    camera.position.setFromSpherical(now).add(target);
    camera.lookAt(target);
    if (left + Math.abs(radius - now.radius) / 10 < 0.003) goal.current = null;
    invalidate();
  });
  return null;
}

function Stars() {
  const geometry = useMemo(() => {
    // The same made-up sky every time; it is a backdrop, not a star map.
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const positions = new Float32Array(900);
    for (let i = 0; i < positions.length; i += 3) {
      const point = new Vector3().setFromSphericalCoords(60, Math.acos(2 * random() - 1), 2 * Math.PI * random());
      point.toArray(positions, i);
    }
    return new BufferGeometry().setAttribute("position", new BufferAttribute(positions, 3));
  }, []);
  return (
    <points geometry={geometry}>
      <pointsMaterial color="#a3afb4" size={1.5} sizeAttenuation={false} transparent opacity={0.45} />
    </points>
  );
}
