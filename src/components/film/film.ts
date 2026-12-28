import {
  LinearMipmapLinearFilter,
  MathUtils,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  type Material,
  type Mesh,
  type Texture,
  type WebGLRenderer,
} from "three";
import { TIMES } from "./chapters";
import { createCities, createStars, createTown } from "./lights";
import { createNeighbourhood } from "./neighbourhood";
import { altitudeKm, METRE, setStage, viewAt } from "./shots";
import { createSky } from "./sky";
import { createSpace } from "./space";

const between = (value: number, low: number, high: number) => MathUtils.smoothstep(value, low, high);
const SWING = 0.4;

export type Labels = { altitudeKm: number; vertical: Vector2 | null; horizontal: Vector2 | null };

/**
 * The whole film for one home. Every frame depends only on its time, so it can be stopped, resumed and
 * entered anywhere.
 */
export function createFilm(home: { lat: number; lon: number } | null, positions: readonly number[]) {
  const stage = setStage(home, positions);
  const camera = new PerspectiveCamera();
  const sky = createSky(stage.turn, stage.sun);
  const town = createTown(5200);
  const stars = createStars(700);
  const quarter = createNeighbourhood(stage);
  quarter.group.scale.setScalar(METRE);
  const space = createSpace(stage, positions);
  let cities: ReturnType<typeof createCities> | null = null;
  let earth: Texture | null = null;
  let isDisposed = false;

  // Each depth of the picture is a scene of its own, from the sky to what stands nearest.
  const [backdrop, lights, near, far] = [new Scene(), new Scene(), new Scene(), new Scene()];
  backdrop.add(sky.mesh, stars.points);
  sky.mesh.renderOrder = -1;
  lights.add(town.points);
  near.add(quarter.group);
  far.add(space.group);

  const drawing = new Vector2();
  const screen = new Vector2();

  /** Moves the middle of the picture up, to leave room for the caption. */
  const lift = (aspect: number) => (aspect < 0.85 ? 0.3 : 0.24);

  function draw(renderer: WebGLRenderer, time: number): Labels {
    renderer.getSize(screen);
    renderer.getDrawingBufferSize(drawing);
    const aspect = screen.x / screen.y;
    const pixel = drawing.y / screen.y;
    const view = viewAt(stage, aspect, time);
    const distance = view.eye.distanceTo(view.focus);
    const height = altitudeKm(view.eye);
    const altitude = height / 6378.137;

    camera.fov = view.fov;
    camera.aspect = aspect;
    camera.up.copy(view.up);
    camera.position.copy(view.eye);
    camera.lookAt(view.focus);
    camera.updateMatrixWorld();
    const lens = (closest: number, farthest: number) => {
      camera.near = closest;
      camera.far = farthest;
      camera.updateProjectionMatrix();
      camera.projectionMatrix.elements[9] = -lift(aspect);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    };

    renderer.autoClear = false;
    renderer.clear();

    lens(0.1, 10);
    sky.uniforms.uUnproject.value.copy(camera.projectionMatrixInverse);
    sky.uniforms.uTurnCamera.value.setFromMatrix4(camera.matrixWorld);
    sky.uniforms.uEye.value.copy(view.eye);
    sky.uniforms.uAbove.value = view.eye.lengthSq() + 2 * view.eye.y;
    sky.uniforms.uAltitude.value = altitude;
    sky.uniforms.uDrift.value = time * 0.0012;
    if (earth) sky.uniforms.uHasEarth.value = Math.min(1, sky.uniforms.uHasEarth.value + 0.04);
    stars.uniforms.uScale.value = pixel;
    stars.uniforms.uEye.value.copy(view.eye);
    stars.uniforms.uAbove.value = sky.uniforms.uAbove.value;
    renderer.render(backdrop, camera);

    const drawTown = () => {
      const fade = 1 - between(Math.log10(height), 2.3, 3.1);
      if (fade === 0) return;
      lens(distance * 0.02, distance * 60);
      town.uniforms.uScale.value = pixel;
      town.uniforms.uFade.value = fade;
      renderer.render(lights, camera);
    };
    // From high up the street lights outshine the roofs; near the ground the roofs stand in front of them.
    if (height < 0.7) drawTown();
    if (height < 6) {
      lens(1.5 * METRE, 12000 * METRE);
      quarter.move(time);
      renderer.clearDepth();
      renderer.render(near, camera);
    }
    if (height >= 0.7) drawTown();
    if (height > 150) {
      const shown = between(Math.log10(height), 2.2, 3.5);
      // Closer than the ground below, or the Earth would not hide the satellites behind it.
      lens(Math.min(0.05, altitude * 0.4), 60);
      if (cities) {
        cities.uniforms.uScale.value = pixel;
        cities.uniforms.uFade.value = shown;
        cities.uniforms.uEye.value.copy(view.eye);
        cities.points.visible = shown > 0;
      }
      const closing = between(time, TIMES.dive + 1.2, TIMES.signal);
      const wide = between(time, TIMES.orbit - 1.6, TIMES.orbit);
      space.beltMaterial.opacity = 0.5 * wide * (1 - 0.6 * closing);
      space.sizeFleet(MathUtils.lerp(0.4, 0.13, closing));
      space.soft.position.copy(view.eye).sub(view.focus);
      for (const [wave, amount, start] of [
        [space.vertical, 1, TIMES.orbit - 0.6],
        [space.horizontal, 0.82, TIMES.signal + 0.6],
      ] as const) {
        const isVertical = wave === space.vertical;
        wave.uTime.value = time;
        wave.uScreen.value.copy(drawing);
        wave.uWidth.value = pixel * (isVertical ? 2.6 + 2.6 * closing : 2.6);
        wave.uSize.value = SWING * amount * (isVertical ? between(time, TIMES.dive + 1.4, TIMES.signal + 0.4) : 1);
        wave.uFront.value = Math.max(0, time - start) * (isVertical ? 5 : 3.2);
        wave.uFade.value = isVertical ? 1 : 0.85;
      }
      renderer.clearDepth();
      renderer.render(far, camera);
    }

    const place = (point: Vector3) => {
      const { x, y, z } = point.project(camera);
      return z < 1 && Math.abs(x) < 0.97 && Math.abs(y) < 0.97
        ? new Vector2(((x + 1) / 2) * screen.x, ((1 - y) / 2) * screen.y)
        : null;
    };
    const inSignal = height > 150;
    return {
      altitudeKm: height,
      vertical: inSignal && time > TIMES.signal ? place(space.crest("vertical", 1.75, SWING * 1.12)) : null,
      horizontal: inSignal && time > TIMES.signal + 1.6 ? place(space.crest("horizontal", 1.2, SWING * 1.05)) : null,
    };
  }

  return {
    draw,
    /** Prepares every part of the film before it starts, so that nothing stutters when it first appears. */
    warmUp: (renderer: WebGLRenderer) =>
      Promise.all([backdrop, lights, near, far].map((scene) => renderer.compileAsync(scene, camera))),
    /** Downloads the picture of the Earth and the city lights. The film can start without them. */
    async load(isLarge: boolean, anisotropy: number) {
      const [picture, data] = await Promise.all([
        new TextureLoader().loadAsync(isLarge ? "/earth/earth-4096.webp" : "/earth/earth-2048.webp"),
        fetch("/earth/lights.bin").then((response) => (response.ok ? response.arrayBuffer() : new ArrayBuffer(0))),
      ]);
      if (isDisposed) return picture.dispose();
      picture.colorSpace = SRGBColorSpace;
      picture.minFilter = LinearMipmapLinearFilter;
      picture.anisotropy = Math.min(4, anisotropy);
      earth = picture;
      sky.uniforms.uEarth.value = picture;
      cities = createCities(new Int16Array(data), stage.turn, stage.sun);
      cities.points.visible = false;
      cities.points.renderOrder = -2;
      far.add(cities.points);
    },
    dispose() {
      isDisposed = true;
      earth?.dispose();
      for (const scene of [backdrop, lights, near, far]) {
        scene.traverse((object) => {
          const { geometry, material } = object as Partial<Mesh>;
          geometry?.dispose();
          for (const one of [material ?? []].flat() as (Material & { map?: Texture | null; emissiveMap?: Texture | null })[]) {
            one.map?.dispose();
            one.emissiveMap?.dispose();
            one.dispose();
          }
        });
      }
      sky.uniforms.uNoise.value.dispose();
    },
  };
}

export type Film = ReturnType<typeof createFilm>;
