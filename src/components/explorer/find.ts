import type { Kind, Layer } from "@/lib/kinds";
import { look } from "@/lib/look";
import { groupByPosition, satelliteKeys, type PositionGroup, type SatelliteSummary } from "@/lib/satellites";
import { normalize, searchItems } from "@/lib/search";
import type { SpacecraftSummary } from "@/lib/spacecraft";
import { GROUPS } from "@/lib/groups";

/** Which satellites the scene and the list show. */
export type Filter = {
  query: string;
  kind: Kind | null;
  layer: Layer | null;
  /** One constellation, such as GPS alone among everything for navigation. */
  group: string | null;
  /** Leaves out what is below the horizon of the city now, or not known to be above it. */
  onlyUp: boolean;
};
export const NO_FILTER: Filter = { query: "", kind: null, layer: null, group: null, onlyUp: false };

export type Group = PositionGroup<SatelliteSummary> & { isUp: boolean };
type Place = { lat: number; lon: number } | null;

export type Found = {
  groups: Group[];
  others: SpacecraftSummary[];
  /** Those out of service among what the words or the constellation name. The scene leaves them out. */
  retired: SatelliteSummary[];
  /** Satellites in each layer, with the members of the fleets, whatever layer is chosen. */
  counts: Partial<Record<Layer, number>>;
};

type Sorted = { kinds: readonly Kind[]; layer: Layer | null; group: string | null };

/** Whether the choices let a satellite through. One of unknown kind only shows among all kinds. */
export const passes = (one: Sorted, { kind, layer, group }: Pick<Filter, "kind" | "layer" | "group">) =>
  (kind === null || one.kinds.includes(kind)) &&
  (layer === null || one.layer === layer) &&
  (group === null || one.group === group);

const NOBODY: ReadonlySet<string> = new Set();

/** What the filter lets through. `above` holds the pages of those that cross the sky of the city now. */
export function find(satellites: readonly SatelliteSummary[], spacecraft: readonly SpacecraftSummary[], filter: Filter, place: Place, above: ReadonlySet<string> = NOBODY): Found {
  const anywhere = { ...filter, layer: null };
  const isUp = (position: number) => !place || look(place.lat, place.lon, position).elevation > 0;
  const search = <T,>(items: T[], keys: (item: T) => string[]) =>
    filter.query.trim() ? searchItems(items, keys, filter.query, items.length) : items;

  const named = search(
    satellites.filter((s) => passes(s, anywhere) && (!filter.onlyUp || (s.status !== "retired" && isUp(s.orbitalPosition)))),
    satelliteKeys,
  );
  const onBelt = named.filter((s) => s.status !== "retired");
  const elsewhere = search(spacecraft.filter((s) => passes(s, anywhere) && (!filter.onlyUp || above.has(s.slug))), (s) => [normalize(s.name), normalize(s.nameFa ?? ""), normalize(s.operator)].filter(Boolean));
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
    retired: filter.query.trim() || filter.group ? named.filter((s) => s.status === "retired" && isLayer(s)) : [],
    counts,
  };
}

/** The kinds that at least one satellite has. */
export const availableKinds = (...lists: (readonly { kinds: readonly Kind[] }[])[]) =>
  new Set(lists.flatMap((list) => list.flatMap(({ kinds }) => kinds)));

export type Members = { group: string; count: number };
/** The constellations that have satellites of this kind, with how many they have. */
export function groupsIn(satellites: readonly SatelliteSummary[], spacecraft: readonly SpacecraftSummary[], kind: Kind | null): Members[] {
  const counts = new Map<string, number>();
  const add = (one: Sorted, members: number) => {
    const group = passes(one, { kind, layer: null, group: null }) ? one.group : null;
    if (group) counts.set(group, (counts.get(group) ?? 0) + members);
  };
  for (const one of satellites) if (one.status !== "retired") add(one, 1);
  for (const one of spacecraft) add(one, one.members ?? 1);
  return GROUPS.flatMap(({ id }) => (counts.has(id) ? [{ group: id, count: counts.get(id)! }] : []));
}

/** The filter after a change. A choice that would leave nothing to see beside the new one is given up. */
export function refined(filter: Filter, change: Partial<Filter>, satellites: readonly SatelliteSummary[], spacecraft: readonly SpacecraftSummary[]): Filter {
  const next = { ...filter, ...change };
  if (change.kind !== undefined && next.group && !groupsIn(satellites, spacecraft, next.kind).some(({ group }) => group === next.group)) next.group = null;
  if ((change.kind !== undefined || change.group !== undefined) && change.layer === undefined && next.layer) {
    const isLeft = [...satellites, ...spacecraft].some((one) => passes(one, next));
    if (!isLeft) next.layer = null;
  }
  return next;
}
