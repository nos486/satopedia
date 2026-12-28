"use client";

import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { Box3, BufferAttribute, BufferGeometry, Group, Material, Matrix4, Mesh, Quaternion, Sphere, Texture, Vector3 } from "three";
import { random } from "@/components/film/random";
import type { ModelId } from "@/models/catalog";
import type { LandmarkId } from "@/models/landmarks";
import { loadLandmark, loadModel } from "@/models/load";
import { Stage } from "../scene/stage";
import { useReducedMotion } from "../scene/use-reduced-motion";

export type Shown = { kind: "craft"; id: ModelId } | { kind: "landmark"; id: LandmarkId };

type Props = {
  shown: Shown;
  /** How near the camera stands: 1 shows the whole model. */
  zoom: number;
  isNight: boolean;
};

const FOV = 32;
const DAY = "#7fa6bd";

/** Turns a craft so that its face with the antennas looks past the camera and its wings rise to one side. */
const ACROSS = (() => {
  const face = new Vector3(-0.95, 0.12, 0.45).normalize();
  const wings = new Vector3(0.5, 0.42, 0.87);
  const outward = face.clone().negate();
  wings.addScaledVector(outward, -wings.dot(outward)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(outward, wings, outward.clone().cross(wings)));
})();

export default function ModelScene(props: Props) {
  const reducedMotion = useReducedMotion();
  const { shown, isNight } = props;
  const isCraft = shown.kind === "craft";
  const isDark = isCraft || isNight;
  return (
    <Stage animated={!reducedMotion} minAspect={1} camera={{ position: isCraft ? [-2.7, 0.9, 2.7] : [1.9, 0.85, 3.4], fov: FOV, near: 0.05, far: 60 }}>
      <color attach="background" args={[isCraft ? "#0c1216" : isNight ? "#0f1a26" : DAY]} />
      {isDark && <Stars />}
      <hemisphereLight args={["#ffffff", isCraft ? "#2b373e" : "#8a7a66", isCraft ? 1.5 : isNight ? 0.6 : 1.5]} />
      <directionalLight position={[-3, 3, 4]} intensity={isCraft || !isNight ? 2.6 : 0.35} color={isCraft || !isNight ? "#fff6e8" : "#9dbfe0"} />
      <Model {...props} turning={!reducedMotion} />
      <Camera zoom={props.zoom} subject={shown.id} />
      <OrbitControls enablePan={false} enableZoom={false} maxPolarAngle={isCraft ? Math.PI : Math.PI * 0.49} />
    </Stage>
  );
}

function Model({ shown, isNight, turning }: Props & { turning: boolean }) {
  const holder = useRef<Group>(null);
  const spinner = useRef<Group>(null);
  const invalidate = useThree((state) => state.invalidate);
  const [, fail] = useState();
  const { kind, id } = shown;

  useEffect(() => {
    let isGone = false;
    let model: Group | undefined;
    const place = holder.current!;
    (kind === "craft" ? loadModel(id) : loadLandmark(id)).then(
      (made) => {
        if (isGone) return dispose(made);
        model = made;
        // Every model is brought to one size, with its middle where the camera looks.
        const bounds = new Box3().setFromObject(made);
        const { center, radius } = bounds.getBoundingSphere(new Sphere());
        const size = bounds.getSize(new Vector3());
        const frame = new Group();
        frame.add(made);
        made.position.copy(center).negate();
        frame.scale.setScalar(1 / radius);
        // Long wings lie across the picture, where there is more room.
        if (kind === "craft") {
          if (size.y > Math.max(size.x, size.z) * 1.4) frame.quaternion.copy(ACROSS);
          else frame.rotation.z = 0.25;
        }
        place.add(frame);
        invalidate();
      },
      (error: unknown) =>
        fail(() => {
          throw error; // for the frame around the scene, which shows its stand-in
        }),
    );
    return () => {
      isGone = true;
      place.clear();
      if (model) dispose(model);
    };
  }, [kind, id, invalidate]);

  useFrame((_, delta) => {
    if (turning) spinner.current!.rotation.y += Math.min(delta, 0.1) * 0.22;
  });
  return (
    <group ref={spinner}>
      <group ref={holder} />
      {kind === "landmark" && <Ground isNight={isNight} />}
    </group>
  );
}

/** The plain a building stands on, fading into the sky. It follows the building's foot. */
function Ground({ isNight }: { isNight: boolean }) {
  const disc = useRef<Mesh>(null);
  useFrame(() => {
    const model = disc.current!.parent!.children[0]!.children[0];
    disc.current!.visible = model !== undefined;
    if (model) disc.current!.position.y = (model.children[0]!.position.y - 0.4) * model.scale.x;
  });
  return (
    <mesh ref={disc} rotation-x={-Math.PI / 2} visible={false}>
      <circleGeometry args={[1.5, 64]} />
      <meshLambertMaterial color={isNight ? "#4c5a52" : "#8b957c"} />
    </mesh>
  );
}

function Camera({ zoom, subject }: { zoom: number; subject: string }) {
  const get = useThree((state) => state.get);
  useEffect(() => {
    const { camera, invalidate } = get();
    camera.position.setLength(1.02 / Math.sin((FOV * Math.PI) / 360) / zoom);
    invalidate();
  }, [get, zoom, subject]);
  return null;
}

function Stars() {
  const geometry = useMemo(() => {
    const next = random(90210);
    const points = new Float32Array(420 * 3);
    const point = new Vector3();
    for (let i = 0; i < points.length; i += 3) {
      point.set(next() - 0.5, next() - 0.5, next() - 0.5).setLength(30).toArray(points, i);
    }
    return new BufferGeometry().setAttribute("position", new BufferAttribute(points, 3));
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <points geometry={geometry}>
      <pointsMaterial color="#a3afb4" size={1.6} sizeAttenuation={false} />
    </points>
  );
}

function dispose(model: Group) {
  for (const mesh of model.children as Mesh<BufferGeometry, Material>[]) {
    mesh.geometry.dispose();
    const pictures = new Set(Object.values(mesh.material).filter((value) => value instanceof Texture));
    for (const picture of pictures) picture.dispose();
    mesh.material.dispose();
  }
}
