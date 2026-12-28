import type { Kind, Layer } from "@/lib/kinds";
import { look } from "@/lib/look";
import { groupByPosition, satelliteKeys, type PositionGroup, type SatelliteSummary } from "@/lib/satellites";
import { normalize, searchItems } from "@/lib/search";
import type { SpacecraftSummary } from "@/lib/spacecraft";

/** Which satellites the scene and the list show. */
export type Filter = {
  query: string;
  kind: Kind | null;
  layer: Layer | null;
  /** Leaves out geostationary satellites below the horizon of the city. */
  onlyUp: boolean;
};
export const NO_FILTER: Filter = { query: "", kind: null, layer: null, onlyUp: false };

export type Group = PositionGroup<SatelliteSummary> & { isUp: boolean };
type Place = { lat: number; lon: number } | null;

export type Found = {
  groups: Group[];
  others: SpacecraftSummary[];
  /** Satellites in each layer, with the members of the fleets, whatever layer is chosen. */
  counts: Partial<Record<Layer, number>>;
};

/** What the filter lets through. A satellite of unknown kind only shows among all kinds. */
export function find(satellites: readonly SatelliteSummary[], spacecraft: readonly SpacecraftSummary[], filter: Filter, place: Place): Found {
  const isKind = ({ kinds }: { kinds: readonly Kind[] }) => filter.kind === null || kinds.includes(filter.kind);
  const isUp = (position: number) => !place || look(place.lat, place.lon, position).elevation > 0;
  const search = <T,>(items: T[], keys: (item: T) => string[]) =>
    filter.query.trim() ? searchItems(items, keys, filter.query, items.length) : items;

  const onBelt = search(
    satellites.filter((s) => s.status !== "retired" && isKind(s) && (!filter.onlyUp || isUp(s.orbitalPosition))),
    satelliteKeys,
  );
  const elsewhere = search(spacecraft.filter(isKind), (s) => [normalize(s.name), normalize(s.nameFa ?? ""), normalize(s.operator)].filter(Boolean));
  const counts: Found["counts"] = {};
  const count = (layer: Layer | null, by: number) => {
    if (layer) counts[layer] = (counts[layer] ?? 0) + by;
  };
  for (const { layer } of onBelt) count(layer, 1);
  for (const { layer, members } of elsewhere) count(layer, members ?? 1);

  const isLayer = ({ layer }: { layer: Layer | null }) => filter.layer === null || layer === filter.layer;
  return {
    groups: groupByPosition(onBelt.filter(isLayer)).map((group) => ({ ...group, isUp: isUp(group.position) })),
    // Fleets first: they are what most people look for.
    others: elsewhere.filter(isLayer).sort((a, b) => (b.members ?? 0) - (a.members ?? 0)),
    counts,
  };
}

/** The kinds that at least one satellite has. */
export const availableKinds = (...lists: (readonly { kinds: readonly Kind[] }[])[]) =>
  new Set(lists.flatMap((list) => list.flatMap(({ kinds }) => kinds)));
