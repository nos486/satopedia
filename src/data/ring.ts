/** Worked out there from orbits of 22 to 24 December 2026. */
const FOCUS = "Orbital Focus, December 2026, accurate to 3 degrees";

/**
 * Working geostationary satellites for which GCAT's active list still gives the orbit of their first weeks, on
 * the way up. Position in degrees east as the named source gives it, or null when the source says only that the
 * satellite is geostationary. Raise CATALOGUE_VERSION after a change, so that sites read the catalogue again.
 */
export const IN_RING: Record<number, { position: number | null; source: string }> = {
  // ABS
  41588: { position: 75, source: "Wikipedia: ABS (satellite operator)" }, // ABS-2A
  40424: { position: -3, source: "Wikipedia: ABS (satellite operator)" }, // ABS-3A
  // AEHF SV-3 to SV-6
  39256: { position: -124.1, source: FOCUS },
  43651: { position: -67.6, source: FOCUS },
  44481: { position: 93, source: FOCUS },
  45465: { position: 137.8, source: FOCUS },
  55508: { position: -61, source: "Wikipedia: Amazonas Nexus" },
  39237: { position: 65, source: "Wikipedia: Spacecom" }, // Amos 4
  44186: { position: 30.5, source: "Arabsat broadcast page" }, // Arabsat 6A
  60086: { position: 19.2, source: "SES fleet map (July 2024)" }, // Astra 1P
  43632: { position: 45.1, source: "Azercosmos" }, // Azerspace-2
  56757: { position: 26, source: "Wikipedia: Arabsat" }, // Badr 8
  42801: { position: 1.9, source: "Wikipedia: List of satellites in geosynchronous orbit" }, // BulgariaSat-1
  41893: { position: -97.1, source: "Hughes press release" }, // EchoStar 19
  // Eutelsat
  40425: { position: -114.9, source: "Wikipedia: Eutelsat" }, // 115 West B
  41589: { position: -117, source: "Eutelsat video neighbourhoods brochure" }, // 117 West B
  42741: { position: 172, source: "Eutelsat video neighbourhoods brochure" }, // 172B
  59346: { position: 36, source: "Eutelsat video neighbourhoods brochure" }, // 36D
  39773: { position: 3, source: "Wikipedia: Eutelsat" }, // 3B
  44624: { position: -5, source: "Wikipedia: Eutelsat" }, // 5 West B
  44334: { position: 7, source: "Eutelsat video neighbourhoods brochure" }, // 7C
  54048: { position: 13, source: "Eutelsat video neighbourhoods brochure" }, // Hotbird 13F
  45027: { position: 7.2, source: "Wikipedia: List of satellites in geosynchronous orbit" }, // Konnect
  53765: { position: 2.7, source: "Wikipedia: Eutelsat" }, // Konnect VHTS
  44034: { position: 39, source: "Hellas Sat" }, // SGS-1, the same satellite as Hellas Sat 4
  // Inmarsat 5F1 to 5F3
  39476: { position: 62.6, source: "Wikipedia: Inmarsat" },
  40384: { position: -55, source: "Wikipedia: Inmarsat" },
  40882: { position: 179.6, source: "Wikipedia: Inmarsat" },
  64723: { position: 0, source: "Wikipedia: List of satellites in geosynchronous orbit" }, // Meteosat 13
  39206: { position: -177, source: "Wikipedia: Mobile User Objective System" }, // MUOS 2
  41622: { position: -105.1, source: FOCUS }, // MUOS 5
  44048: { position: 148, source: "Wikipedia: Nusantara Satu" },
  58698: { position: null, source: "Space Daily, June 2024" }, // Ovzon 3
  // SES
  39460: { position: 95, source: "SES fleet map (July 2024)" }, // SES-8
  43488: { position: 95, source: "SES fleet map (July 2024)" }, // SES-12
  43175: { position: -47.5, source: "SES fleet map (July 2024)" }, // SES-14
  42709: { position: -129, source: "Wikipedia: List of satellites in geosynchronous orbit" }, // SES-15
  49332: { position: -67.1, source: "Wikipedia: SES-17" },
  62852: { position: 29, source: "Wikipedia: Spainsat NG" }, // Spainsat NG-1
  // Syracuse 4A and 4B
  49333: { position: null, source: "CNES" },
  57214: { position: -6.4, source: FOCUS },
  62483: { position: 44.3, source: "Advanced Television, October 2025" }, // Thuraya 4-NGS
  39500: { position: 78.5, source: "Wikipedia: Thaicom 6" },
  41552: { position: 78.5, source: "Wikipedia: Thaicom 8" },
  39522: { position: 42, source: "Türksat fleet page" }, // Türksat 4A
  50212: { position: 42, source: "Türksat fleet page" }, // Türksat 5B
  68893: { position: 158.6, source: FOCUS }, // Viasat-3 F3
  // WGS SV-5 and SV-7
  39168: { position: -52.5, source: FOCUS },
  40746: { position: 175, source: FOCUS },
  62456: { position: 157, source: FOCUS }, // Agila
  62455: { position: -83.1, source: FOCUS }, // NuView Alpha
  62457: { position: -83.1, source: FOCUS }, // NuView Bravo
  64784: { position: -4, source: FOCUS }, // Dror 1
  50319: { position: 83.8, source: FOCUS }, // Inmarsat 6 F1
  65588: { position: 112.9, source: FOCUS }, // Nusantara Lima
  62485: { position: 127.4, source: FOCUS }, // Shi Jian 25
  69728: { position: -115.3, source: FOCUS }, // SXM-11
  66454: { position: -79, source: FOCUS }, // Viasat-3 F2, which GCAT calls Viasat-3 EMEA
};
