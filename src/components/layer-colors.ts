import type { Layer } from "@/lib/kinds";

/** The same colour marks a layer in the scene and in the choices. */
export const LAYER_COLORS: Record<Layer, string> = {
  lowest: "#58b4d8",
  low: "#5fd0a5",
  medium: "#b79cf0",
  geostationary: "#f0b23e",
  high: "#ef8fa8",
  beyond: "#a3afb4",
};
