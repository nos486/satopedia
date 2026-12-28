import { Box3, Vector3, type Group, type Mesh } from "three";
import type { ModelId } from "./catalog";
import { Kit } from "./kit";
import type { LandmarkId } from "./landmarks";

type Draw = (kit: Kit) => void;

const comsat = (id: keyof typeof import("./craft/comsats").comsats) => () => import("./craft/comsats").then((m) => m.comsats[id]);

/** Where each model is drawn. A file is only downloaded when one of its models is asked for. */
const CRAFT: Record<ModelId, () => Promise<Draw>> = {
  iss: () => import("./craft/stations").then((m) => m.iss),
  tiangong: () => import("./craft/stations").then((m) => m.tiangong),
  hubble: () => import("./craft/telescopes").then((m) => m.hubble),
  webb: () => import("./craft/telescopes").then((m) => m.webb),
  sputnik: () => import("./craft/ships").then((m) => m.sputnik),
  soyuz: () => import("./craft/ships").then((m) => m.soyuz),
  dragon: () => import("./craft/ships").then((m) => m.dragon),
  rocketStage: () => import("./craft/ships").then((m) => m.rocketStage),
  voyager: () => import("./craft/science").then((m) => m.voyager),
  sdo: () => import("./craft/science").then((m) => m.sdo),
  mms: () => import("./craft/science").then((m) => m.mms),
  explorer: () => import("./craft/science").then((m) => m.explorer),
  goesR: () => import("./craft/weather").then((m) => m.goesR),
  himawari: () => import("./craft/weather").then((m) => m.himawari),
  meteosat: () => import("./craft/weather").then((m) => m.meteosat),
  meteosat3: () => import("./craft/weather").then((m) => m.meteosat3),
  fengyun2: () => import("./craft/weather").then((m) => m.fengyun2),
  fengyun4: () => import("./craft/weather").then((m) => m.fengyun4),
  elektro: () => import("./craft/weather").then((m) => m.elektro),
  landsat: () => import("./craft/earth").then((m) => m.landsat),
  sentinel1: () => import("./craft/earth").then((m) => m.sentinel1),
  sentinel2: () => import("./craft/earth").then((m) => m.sentinel2),
  terra: () => import("./craft/earth").then((m) => m.terra),
  observer: () => import("./craft/earth").then((m) => m.observer),
  gps: () => import("./craft/navigation").then((m) => m.gps),
  galileo: () => import("./craft/navigation").then((m) => m.galileo),
  glonass: () => import("./craft/navigation").then((m) => m.glonass),
  beidou: () => import("./craft/navigation").then((m) => m.beidou),
  starlink: () => import("./craft/fleets").then((m) => m.starlink),
  oneweb: () => import("./craft/fleets").then((m) => m.oneweb),
  iridium: () => import("./craft/fleets").then((m) => m.iridium),
  cubesat: () => import("./craft/fleets").then((m) => m.cubesat),
  tdrs: () => import("./craft/relays").then((m) => m.tdrs),
  sbirs: () => import("./craft/relays").then((m) => m.sbirs),
  aehf: () => import("./craft/relays").then((m) => m.aehf),
  mev: () => import("./craft/relays").then((m) => m.mev),
  bigMesh: () => import("./craft/comsats").then((m) => m.bigMesh),
  boeing702: comsat("boeing702"),
  boeing601: comsat("boeing601"),
  ssl1300: comsat("ssl1300"),
  spacebus: comsat("spacebus"),
  eurostar: comsat("eurostar"),
  a2100: comsat("a2100"),
  geostar: comsat("geostar"),
  dfh4: comsat("dfh4"),
  express: comsat("express"),
  isro: comsat("isro"),
  ds2000: comsat("ds2000"),
  comsat: comsat("comsat"),
};

const PLACES: Record<LandmarkId, () => Promise<Draw>> = {
  milad: () => import("./places/iran").then((m) => m.milad),
  azadi: () => import("./places/iran").then((m) => m.azadi),
  naqshJahan: () => import("./places/iran").then((m) => m.naqshJahan),
  hafez: () => import("./places/iran").then((m) => m.hafez),
  razavi: () => import("./places/iran").then((m) => m.razavi),
  elGoli: () => import("./places/iran").then((m) => m.elGoli),
  amirChakhmaq: () => import("./places/iran").then((m) => m.amirChakhmaq),
  whiteBridge: () => import("./places/iran").then((m) => m.whiteBridge),
  avicenna: () => import("./places/iran").then((m) => m.avicenna),
  eiffel: () => import("./places/towers").then((m) => m.eiffel),
  tokyoTower: () => import("./places/towers").then((m) => m.tokyoTower),
  fernsehturm: () => import("./places/towers").then((m) => m.fernsehturm),
  ostankino: () => import("./places/towers").then((m) => m.ostankino),
  cnTower: () => import("./places/towers").then((m) => m.cnTower),
  orientalPearl: () => import("./places/towers").then((m) => m.orientalPearl),
  kuwaitTowers: () => import("./places/towers").then((m) => m.kuwaitTowers),
  spaceNeedle: () => import("./places/towers").then((m) => m.spaceNeedle),
  burjKhalifa: () => import("./places/skyscrapers").then((m) => m.burjKhalifa),
  empireState: () => import("./places/skyscrapers").then((m) => m.empireState),
  petronas: () => import("./places/skyscrapers").then((m) => m.petronas),
  kingdomCentre: () => import("./places/skyscrapers").then((m) => m.kingdomCentre),
  flameTowers: () => import("./places/skyscrapers").then((m) => m.flameTowers),
  taipei101: () => import("./places/skyscrapers").then((m) => m.taipei101),
  marinaBay: () => import("./places/skyscrapers").then((m) => m.marinaBay),
  bigBen: () => import("./places/monuments").then((m) => m.bigBen),
  hagiaSophia: () => import("./places/monuments").then((m) => m.hagiaSophia),
  pyramids: () => import("./places/monuments").then((m) => m.pyramids),
  templeOfHeaven: () => import("./places/monuments").then((m) => m.templeOfHeaven),
  tajMahal: () => import("./places/monuments").then((m) => m.tajMahal),
  indiaGate: () => import("./places/monuments").then((m) => m.indiaGate),
  operaHouse: () => import("./places/monuments").then((m) => m.operaHouse),
  colosseum: () => import("./places/monuments").then((m) => m.colosseum),
  parthenon: () => import("./places/monuments").then((m) => m.parthenon),
  shaheed: () => import("./places/monuments").then((m) => m.shaheed),
  goldenGate: () => import("./places/monuments").then((m) => m.goldenGate),
  redeemer: () => import("./places/monuments").then((m) => m.redeemer),
};

function made(draw: Draw): Group {
  const kit = new Kit();
  draw(kit);
  return kit.build();
}

/**
 * A satellite with the Earth towards -x and its panels along y, around the origin and 1 unit along its longest
 * side. Each call makes new shapes and materials, which the caller may dispose of.
 */
export async function loadModel(id: ModelId): Promise<Group> {
  const group = made(await CRAFT[id]());
  const bounds = new Box3().setFromObject(group);
  const size = bounds.getSize(new Vector3());
  const middle = bounds.getCenter(new Vector3());
  const scale = 1 / Math.max(size.x, size.y, size.z);
  for (const mesh of group.children) (mesh as Mesh).geometry.translate(-middle.x, -middle.y, -middle.z).scale(scale, scale, scale);
  return group;
}

/**
 * The building of a city in metres, standing on the origin with its front towards +z. The mesh named "lights"
 * glows by itself. As above, the caller owns what it gets.
 */
export async function loadLandmark(id: LandmarkId): Promise<Group> {
  return made(await PLACES[id]());
}
