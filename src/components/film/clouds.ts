import { Color, Group, MathUtils, Sprite, SpriteMaterial, type Vector3 } from "three";
import { random } from "./random";
import { pictureOf } from "./shapes";
import { METRE } from "./shots";

const COUNT = 46;
/** Metres over the city. */
const [LOWEST, HIGHEST] = [1500, 7000];
/** Kilometres between which the camera sees them: not from the street, and not from space. */
const SEEN = [0.9, 2, 30, 70] as const;
/** What the light of the hour makes of them: at night, at dusk, for which they are painted, and by day. */
const [NIGHT, DUSK, DAY] = [new Color(0.13, 0.17, 0.24), new Color(1, 1, 1), new Color(1.25, 1.4, 1.5)];

/** One tuft of cloud, made of many soft balls. */
const tuft = (seed: number) =>
  pictureOf(256, 160, (context) => {
    const next = random(seed);
    for (let i = 0; i < 42; i++) {
      const [along, size] = [next() * 2 - 1, 16 + next() * 34];
      const x = 128 + along * 82;
      const y = 92 - next() * 46 * (1 - along * along);
      const ball = context.createRadialGradient(x, y - size * 0.2, 0, x, y, size);
      // Lit by the last sun from the side, and grey below.
      ball.addColorStop(0, `rgba(${232 - along * 20}, ${205 - along * 8}, ${196 + along * 14}, 0.3)`);
      ball.addColorStop(0.55, "rgba(150, 140, 156, 0.14)");
      ball.addColorStop(1, "rgba(110, 112, 134, 0)");
      context.fillStyle = ball;
      context.fillRect(0, 0, 256, 160);
    }
  });

/** Clouds over the city, which the camera flies through on its way between space and the roofs. */
export function createClouds() {
  const next = random(7);
  const pictures = [tuft(3), tuft(11), tuft(29)];
  const group = new Group();
  const all = Array.from({ length: COUNT }, (_, i) => {
    const sprite = new Sprite(new SpriteMaterial({ map: pictures[i % pictures.length]!, transparent: true, depthTest: false, depthWrite: false, opacity: 0 }));
    const height = MathUtils.lerp(LOWEST, HIGHEST, next());
    // Always some close to the way of the camera, so that they rush past it.
    const away = MathUtils.lerp(0.12, 1.7, next() ** 1.4) * height;
    const angle = next() * 2 * Math.PI;
    sprite.position.set(Math.cos(angle) * away, height, Math.sin(angle) * away).multiplyScalar(METRE);
    const size = (0.5 + next()) * height * 0.62 * METRE;
    sprite.scale.set(size, size * 0.62, 1);
    sprite.material.rotation = (next() - 0.5) * 0.7;
    group.add(sprite);
    return { sprite, size, strength: 0.55 + 0.45 * next() };
  });

  return {
    group,
    /** `height` is that of the camera in kilometres, and `sunHeight` that of the Sun over the city in degrees. */
    show(eye: Vector3, height: number, strength: number, sunHeight: number) {
      const seen = strength * MathUtils.smoothstep(height, SEEN[0], SEEN[1]) * (1 - MathUtils.smoothstep(height, SEEN[2], SEEN[3]));
      group.visible = seen > 0.01;
      if (!group.visible) return;
      const light = NIGHT.clone().lerp(DUSK, MathUtils.smoothstep(sunHeight, -14, -5)).lerp(DAY, MathUtils.smoothstep(sunHeight, 2, 14));
      for (const one of all) {
        one.sprite.material.color.copy(light);
        // What comes close melts into mist instead of being cut by the camera.
        const near = MathUtils.smoothstep(one.sprite.position.distanceTo(eye), 0.25 * one.size, 1.1 * one.size);
        one.sprite.material.opacity = seen * one.strength * near;
      }
    },
  };
}
