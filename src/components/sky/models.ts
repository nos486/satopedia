import type { Group } from "three";

type City = { nameEn: string | null; country: string | null; lat: number; lon: number };
type Craft = { nameEn: string; manufacturer?: string | null; purpose: string | null };

/** The 3D model that suits a satellite. */
export async function craftModel(_craft: Craft): Promise<Group> {
  throw new Error("No models yet");
}

/** The building a city is known by, with its size in metres, or null when there is none for it. */
export async function landmarkAt(_city: City): Promise<{ model: Group; height: number; width: number } | null> {
  return null;
}
