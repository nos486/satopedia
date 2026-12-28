import { Box3, Vector3, type Group, type Mesh } from "three";
import { describe, expect, test } from "vitest";
import { loadCities, nearestCity } from "../../src/lib/cities";
import { MODEL_IDS, modelFor } from "../../src/models/catalog";
import { LANDMARKS, landmarkFor } from "../../src/models/landmarks";
import { loadLandmark, loadModel } from "../../src/models/load";

/** What a mid-range phone can draw beside the rest of a scene. */
const MOST_TRIANGLES = 32_000;

function measure(group: Group) {
  const meshes = group.children as Mesh[];
  const points = meshes.flatMap((mesh) => [mesh.geometry.getAttribute("position"), mesh.geometry.getAttribute("normal")]);
  return {
    triangles: meshes.reduce((sum, mesh) => sum + mesh.geometry.getAttribute("position").count / 3, 0),
    isSound: points.every((attribute) => attribute.array.every(Number.isFinite)),
    bounds: new Box3().setFromObject(group),
  };
}

describe("satellite models", () => {
  test.each(MODEL_IDS)("%s is sound, light and one unit long", async (id) => {
    const { triangles, isSound, bounds } = measure(await loadModel(id));
    expect(isSound).toBe(true);
    expect(triangles).toBeLessThan(MOST_TRIANGLES);
    const size = bounds.getSize(new Vector3());
    expect(Math.max(size.x, size.y, size.z)).toBeCloseTo(1, 3);
  });

  test("a well-known craft gets its own model", () => {
    expect(modelFor({ nameEn: "International Space Station", noradId: 25544 })).toEqual({ id: "iss", fit: "own" });
    expect(modelFor({ nameEn: "HST", noradId: 20580 })).toEqual({ id: "hubble", fit: "own" });
    expect(modelFor({ nameEn: "GOES 16", manufacturer: "LMCSS", purpose: "weather" })).toEqual({ id: "goesR", fit: "own" });
    expect(modelFor({ nameEn: "Meteosat 10", manufacturer: "Thales Alenia", purpose: "weather" }).id).toBe("meteosat");
    expect(modelFor({ nameEn: "Starlink" })).toEqual({ id: "starlink", fit: "own" });
  });

  test("others get the platform of their maker, or a general model", () => {
    expect(modelFor({ nameEn: "Intelsat 20", manufacturer: "SS/Loral", purpose: "communications" })).toEqual({ id: "ssl1300", fit: "family" });
    expect(modelFor({ nameEn: "Hot Bird 8", manufacturer: "Astrium/Toulouse", purpose: null })).toEqual({ id: "eurostar", fit: "family" });
    expect(modelFor({ nameEn: "Gao Fen 4", manufacturer: "CAST", purpose: "earth" })).toEqual({ id: "observer", fit: "general" });
    expect(modelFor({ nameEn: "Unheard-of 1", purpose: "communications" })).toEqual({ id: "comsat", fit: "general" });
    expect(modelFor({ nameEn: "Unheard-of 2", purpose: "something new" }).fit).toBe("general");
  });

  test("the admin's choice wins, and one that no longer exists is ignored", () => {
    expect(modelFor({ nameEn: "Hot Bird 8", model: "hubble" })).toEqual({ id: "hubble", fit: "own" });
    expect(modelFor({ nameEn: "Starlink", model: "gone" }).id).toBe("starlink");
    expect(modelFor({ nameEn: "Starlink", model: "toString" }).id).toBe("starlink");
  });
});

describe("landmarks", () => {
  test.each(LANDMARKS)("$id stands on the ground at its real height", async ({ id, height }) => {
    const { triangles, isSound, bounds } = measure(await loadLandmark(id));
    expect(isSound).toBe(true);
    expect(triangles).toBeLessThan(MOST_TRIANGLES);
    expect(Math.abs(bounds.min.y)).toBeLessThan(0.5);
    expect(Math.abs(bounds.max.y / height - 1)).toBeLessThan(0.07);
  });

  test("a city gets its own, a suburb that of its city, and other places none", () => {
    expect(landmarkFor({ lat: 35.694, lon: 51.422 })?.id).toBe("milad");
    expect(landmarkFor({ lat: 35.699, lon: 51.338 })?.id).toBe("milad");
    expect(landmarkFor({ lat: 32.652, lon: 51.675 })?.id).toBe("naqshJahan");
    expect(landmarkFor({ lat: 34.64, lon: 50.876 })).toBeNull();
  });

  test("every landmark is in a city of the site's list", async () => {
    const cities = await loadCities();
    for (const { id, lat, lon } of LANDMARKS) expect(nearestCity(cities, lat, lon, 12), id).not.toBeNull();
  });
});
