import { Color, Fog, Group, MathUtils, Mesh, MeshLambertMaterial, PlaneGeometry, Scene, type Material, type Vector3 } from "three";
import type { Point } from "@/lib/sky/heavens";
import { createNeighbourhood, landmarkFromRoof, ROOF } from "../film/neighbourhood";
import { setStage } from "../film/shots";

/*
 * The town around the visitor, in metres: the same quarter over which the camera comes down from space, seen from
 * the roof of the home, which is at height 0.
 */

export const EYE = 1.65;

/** The landmark stands a little beside the middle of the first picture. */
export const landmarkAzimuth = (middle: number, isTall: boolean) => middle + (isTall ? 12 : 27);

export function createTown() {
  const scene = new Scene();
  const fog = new Fog("#000", 60, 1700);
  scene.fog = fog;
  const quarter = createNeighbourhood();
  quarter.group.position.y = -ROOF;
  const plain = new Mesh(new PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2).translate(0, -ROOF - 0.4, 0), new MeshLambertMaterial({ color: "#4a4744" }));
  scene.add(plain, quarter.group);

  let landmark: Group | null = null;
  const nightLights: { material: Material & { color?: Color; emissiveIntensity?: number }; color?: Color }[] = [];
  const horizon = new Color();
  const parts = { night: new Color(0.03, 0.026, 0.026), dusk: new Color(0.2, 0.1, 0.075), day: new Color(0.33, 0.48, 0.58) };

  return {
    scene,
    /** Turns the quarter for a city, as the camera from space does. */
    aim: (place: Point, positions: readonly number[]) => quarter.aim(setStage(place, positions)),
    move: quarter.move,
    /** Puts the city's landmark behind the roofs, in this direction. */
    place(model: Group, height: number, width: number, home: Point, azimuth: number) {
      const { at, scale } = landmarkFromRoof(setStage(home), { height, width }, azimuth);
      const holder = new Group();
      holder.add(model);
      holder.position.copy(at).setY(at.y - ROOF);
      holder.scale.setScalar(scale);
      holder.rotation.y = Math.atan2(-at.x, -at.z) + 0.35;
      model.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        // The haze would swallow a tower that stands far away.
        for (const one of [object.material].flat() as (Material & { fog?: boolean })[]) one.fog = false;
        if (object.name !== "lights") return;
        const material = object.material as Material & { color?: Color; emissiveIntensity?: number };
        nightLights.push({ material, color: material.color?.clone() });
      });
      landmark = holder;
      scene.add(holder);
    },
    clearLandmark() {
      landmark?.removeFromParent();
      landmark = null;
      nightLights.length = 0;
    },
    /** Lights the roofs for the height of the Sun in degrees. */
    light(sun: Vector3, height: number, drawn: number) {
      const day = MathUtils.smoothstep(height, -5, 12);
      const dusk = MathUtils.smoothstep(height, -16, -4) * (1 - MathUtils.smoothstep(height, 2, 14));
      const dim = 1 - 0.55 * drawn * MathUtils.smoothstep(height, -8, 2);
      horizon.copy(parts.night).lerp(parts.day, day).lerp(parts.dusk, dusk * 0.75).multiplyScalar(dim);
      fog.color.copy(horizon);
      quarter.light(sun, height, dim);
      const night = 1 - MathUtils.smoothstep(height, -6, 3);
      for (const { material, color } of nightLights) {
        if (color && material.type === "MeshBasicMaterial") material.color!.copy(color).multiplyScalar(0.12 + 0.88 * night);
        else if (material.emissiveIntensity !== undefined) material.emissiveIntensity = night;
      }
    },
  };
}
