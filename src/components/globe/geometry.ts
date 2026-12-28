import { BoxGeometry, BufferAttribute, Color, CylinderGeometry, type BufferGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ORBIT_RADIUS } from "@/lib/look";

const rad = Math.PI / 180;

/** A point over a latitude and longitude, where the Earth's radius is 1 and north is up. */
export function onGlobe(lat: number, lon: number, radius = 1): Vector3 {
  return new Vector3(
    radius * Math.cos(lat * rad) * Math.cos(lon * rad),
    radius * Math.sin(lat * rad),
    -radius * Math.cos(lat * rad) * Math.sin(lon * rad),
  );
}

export const inOrbit = (position: number) => onGlobe(0, position, ORBIT_RADIUS);

/** Whether the Earth is between the viewer and the point. */
export function isBehindEarth(viewer: Vector3, point: Vector3): boolean {
  const path = point.clone().sub(viewer);
  const along = -viewer.dot(path) / path.lengthSq();
  if (along <= 0 || along >= 1) return false;
  return viewer.clone().addScaledVector(path, along).lengthSq() < 0.98;
}

function part(geometry: BufferGeometry, color: string): BufferGeometry {
  const { r, g, b } = new Color(color);
  const count = geometry.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  return geometry.setAttribute("color", new BufferAttribute(colors, 3));
}

/**
 * A communications satellite in general, one unit across its panels. The antennas face -x, and the
 * panels stretch from north to south, as they do on the real ones.
 */
export function satelliteGeometry(): BufferGeometry {
  const parts = [part(new BoxGeometry(0.16, 0.2, 0.14), "#d9c08a"), part(new BoxGeometry(0.02, 0.3, 0.02), "#a3afb4")];
  for (const side of [-1, 1]) {
    for (const panel of [0, 1, 2]) {
      parts.push(part(new BoxGeometry(0.01, 0.105, 0.17).translate(0, side * (0.2 + panel * 0.115), 0), "#3f78b8"));
    }
    parts.push(
      part(
        new CylinderGeometry(0.075, 0.03, 0.03, 20).rotateZ(Math.PI / 2).translate(-0.06, 0, side * 0.13),
        "#ecebe4",
      ),
    );
  }
  parts.push(part(new CylinderGeometry(0.03, 0.05, 0.05, 16).rotateZ(Math.PI / 2).translate(-0.1, 0, 0), "#ecebe4"));
  return mergeGeometries(parts);
}
