/** The stars and constellations that get a name on the picture: right ascension and declination, J2000. */
export const NAMED_STARS = {
  sirius: [101.29, -16.72],
  canopus: [95.99, -52.7],
  arcturus: [213.92, 19.18],
  vega: [279.23, 38.78],
  capella: [79.17, 46.0],
  rigel: [78.63, -8.2],
  procyon: [114.83, 5.23],
  betelgeuse: [88.79, 7.41],
  altair: [297.7, 8.87],
  aldebaran: [68.98, 16.51],
  spica: [201.3, -11.16],
  antares: [247.35, -26.43],
  pollux: [116.33, 28.03],
  fomalhaut: [344.41, -29.62],
  deneb: [310.36, 45.28],
  regulus: [152.09, 11.97],
  polaris: [37.95, 89.26],
  achernar: [24.43, -57.24],
  acrux: [186.65, -63.1],
} as const;

export const NAMED_FIGURES = {
  orion: [84, 0],
  ursaMajor: [168, 55],
  cassiopeia: [15, 61],
  cygnus: [305, 41],
  leo: [160, 17],
  taurus: [64, 18],
  gemini: [107, 25],
  scorpius: [253, -32],
  pegasus: [345, 20],
  perseus: [52, 47],
  andromeda: [12, 36],
  lyra: [284, 34],
  aquila: [293, 4],
  bootes: [219, 30],
  virgo: [200, -2],
  sagittarius: [285, -29],
  canisMajor: [105, -23],
  auriga: [88, 40],
  centaurus: [205, -46],
  crux: [187, -59],
  cetus: [25, -8],
  aquarius: [335, -9],
  pisces: [8, 9],
  aries: [40, 22],
  capricornus: [315, -19],
  eridanus: [60, -20],
  cancer: [130, 19],
  libra: [229, -16],
  hydra: [150, -14],
  ophiuchus: [259, -5],
  hercules: [258, 30],
  draco: [262, 62],
  cepheus: [335, 68],
  ursaMinor: [230, 76],
  corvus: [187, -18],
  grus: [338, -45],
} as const;

export type StarName = keyof typeof NAMED_STARS;
export type FigureName = keyof typeof NAMED_FIGURES;

/** Crewed stations and others that people know by name. Their names are in the messages. */
export const FAMOUS = { 25544: "iss", 48274: "tiangong", 20580: "hubble" } as const;
export const famousName = (id: number) => (FAMOUS as Record<number, (typeof FAMOUS)[keyof typeof FAMOUS] | undefined>)[id];

/** "SL-16 R/B" and the like: the last stage of a rocket that stayed in orbit. */
export const isRocketStage = (name: string) => /\bR\/B\b|\bAKM\b|\bPKM\b/.test(name);
