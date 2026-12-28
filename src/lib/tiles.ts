/*
 * Map tiles in the usual web numbering: level z cuts the world into 2^z by 2^z squares of the Mercator
 * projection, with x from west to east and y from north to south.
 */

export type TileId = { z: number; x: number; y: number };

export const tileKey = ({ z, x, y }: TileId) => `${z}/${x}/${y}`;

export const childrenOf = ({ z, x, y }: TileId): TileId[] =>
  [0, 1, 2, 3].map((i) => ({ z: z + 1, x: x * 2 + (i % 2), y: y * 2 + (i >> 1) }));

/** The place in degrees at a share of a tile, from its north-west corner. */
export function placeInTile({ z, x, y }: TileId, across: number, down: number) {
  const count = 2 ** z;
  return {
    lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + down)) / count))) * 180) / Math.PI,
    lon: ((x + across) / count) * 360 - 180,
  };
}

/** Where a place lies on the whole map, in tiles of a level. */
function onMap(lat: number, lon: number, z: number) {
  const rad = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  const turns = (lon + 180) / 360;
  return { x: (turns - Math.floor(turns)) * 2 ** z, y: ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * 2 ** z };
}

export function tileAt(lat: number, lon: number, z: number): TileId {
  const { x, y } = onMap(lat, lon, z);
  return { z, x: Math.floor(x), y: Math.floor(y) };
}

/** Where a place lies inside a tile, in shares of its sides from the north-west corner. */
export function shareOf(tile: TileId, lat: number, lon: number) {
  const { x, y } = onMap(lat, lon, tile.z);
  return { across: x - tile.x, down: y - tile.y };
}

/** The tile `up` levels higher that holds this one, and the part of it that this one covers. */
export function within({ z, x, y }: TileId, up: number) {
  const parts = 2 ** up;
  const tile = { z: z - up, x: Math.floor(x / parts), y: Math.floor(y / parts) };
  return { tile, scale: 1 / parts, across: (x % parts) / parts, down: (y % parts) / parts };
}

/** What the camera sees of a tile: whether it is in the picture at all, and whether its pixels look coarse there. */
export type Sight = { isSeen: boolean; isCoarse: boolean };

/**
 * Chooses the tiles that cover the picture without gaps or overlaps. A tile gives way to its four parts only when
 * all of them that can be seen are ready, so a coarser picture stays until the sharper one is complete. `wanted`
 * lists everything that has to be there for that, the coarsest first.
 */
export function chooseTiles(root: TileId, deepest: number, sightOf: (tile: TileId) => Sight, isReady: (tile: TileId) => boolean) {
  const wanted: TileId[] = [];
  /** The tiles to draw for this one, or null as long as something is missing. */
  function visit(tile: TileId): TileId[] | null {
    const { isSeen, isCoarse } = sightOf(tile);
    if (!isSeen) return [];
    wanted.push(tile);
    const parts = isCoarse && tile.z < deepest ? childrenOf(tile).map(visit) : null;
    if (!isReady(tile)) return null;
    return parts?.every((part) => part !== null) ? parts.flat() : [tile];
  }
  const drawn = visit(root) ?? [];
  return { drawn, wanted };
}
