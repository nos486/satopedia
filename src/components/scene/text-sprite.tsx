"use client";

import { useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";

/** Flat text that always faces the viewer. `size` is the height of the letters in scene units. */
export function TextSprite({
  text,
  size,
  position,
  color = "#a3afb4",
}: {
  text: string;
  size: number;
  position: [number, number, number];
  color?: string;
}) {
  const { texture, ratio } = useMemo(() => {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d")!;
    const font = `600 48px ${getComputedStyle(document.body).fontFamily}`;
    context.font = font;
    canvas.width = Math.ceil(context.measureText(text).width) + 16;
    canvas.height = 72;
    context.font = font;
    context.fillStyle = color;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, canvas.width / 2, 38);
    const result = new CanvasTexture(canvas);
    result.colorSpace = SRGBColorSpace;
    return { texture: result, ratio: canvas.width / canvas.height };
  }, [text, color]);
  useEffect(() => () => texture.dispose(), [texture]);

  const height = size * 1.5;
  return (
    <sprite position={position} scale={[height * ratio, height, 1]}>
      <spriteMaterial map={texture} transparent depthWrite={false} />
    </sprite>
  );
}
