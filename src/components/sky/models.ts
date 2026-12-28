import { Box3, Vector3, type Group } from "three";
import { modelFor } from "@/models/catalog";
import { landmarkFor } from "@/models/landmarks";
import { loadLandmark, loadModel } from "@/models/load";

/** The 3D model that suits a satellite best. */
export const craftModel = (craft: Parameters<typeof modelFor>[0]): Promise<Group> => loadModel(modelFor(craft).id);

/** The building a city is known by, with its size in metres, or null when there is none for it. */
export async function landmarkAt(place: { lat: number; lon: number }) {
  const landmark = landmarkFor(place);
  if (!landmark) return null;
  const model = await loadLandmark(landmark.id);
  const size = new Box3().setFromObject(model).getSize(new Vector3());
  return { model, height: size.y, width: Math.max(size.x, size.z) };
}
