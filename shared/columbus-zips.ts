/**
 * Authoritative Greater Columbus, OH residential ZIP code registry.
 * Covers all 29 Columbus city proper (432xx) ZIPs plus all 26 surrounding
 * Franklin County & Columbus metro suburb ZIPs (430xx / 431xx) — 55 ZIPs total.
 */

export type ColumbusRegion =
  | "Columbus City Proper (432xx)"
  | "North & West Suburbs (430xx)"
  | "South & East Suburbs (431xx)";

export interface ColumbusZipEntry {
  zip: string;
  area: string;
  region: ColumbusRegion;
  defaultSchoolZone?: string;
}

export const COLUMBUS_METRO_ZIPS: readonly ColumbusZipEntry[] = [
  // ---- Columbus City Proper & Inner Core (432xx — 29 residential ZIPs) ----
  { zip: "43201", area: "University District / Short North", region: "Columbus City Proper (432xx)" },
  { zip: "43202", area: "Clintonville / Old North", region: "Columbus City Proper (432xx)" },
  { zip: "43203", area: "Near East Side / Bronzeville", region: "Columbus City Proper (432xx)" },
  { zip: "43204", area: "West Side / Hilltop", region: "Columbus City Proper (432xx)" },
  { zip: "43205", area: "Olde Towne East / Franklin Park", region: "Columbus City Proper (432xx)" },
  { zip: "43206", area: "German Village / Merion Village", region: "Columbus City Proper (432xx)" },
  { zip: "43207", area: "South Side / Obetz", region: "Columbus City Proper (432xx)" },
  { zip: "43209", area: "Bexley / Eastmoor", region: "Columbus City Proper (432xx)" },
  { zip: "43210", area: "OSU Campus Area", region: "Columbus City Proper (432xx)" },
  { zip: "43211", area: "South Linden", region: "Columbus City Proper (432xx)" },
  { zip: "43212", area: "Grandview Heights / Marble Cliff", region: "Columbus City Proper (432xx)" },
  { zip: "43213", area: "Whitehall / Eastland", region: "Columbus City Proper (432xx)" },
  { zip: "43214", area: "Clintonville / Beechwold", region: "Columbus City Proper (432xx)" },
  { zip: "43215", area: "Downtown / Arena District", region: "Columbus City Proper (432xx)" },
  { zip: "43217", area: "South Columbus / Lockbourne", region: "Columbus City Proper (432xx)" },
  { zip: "43219", area: "Easton / Northeast Columbus", region: "Columbus City Proper (432xx)" },
  { zip: "43220", area: "Upper Arlington (North)", region: "Columbus City Proper (432xx)" },
  { zip: "43221", area: "Upper Arlington / Tri-Village", region: "Columbus City Proper (432xx)" },
  { zip: "43222", area: "Franklinton", region: "Columbus City Proper (432xx)" },
  { zip: "43223", area: "West Side / Valleyview", region: "Columbus City Proper (432xx)" },
  { zip: "43224", area: "North Linden / Forest Park", region: "Columbus City Proper (432xx)" },
  { zip: "43227", area: "East Columbus / Berwick", region: "Columbus City Proper (432xx)" },
  { zip: "43228", area: "Westland / Lincoln Village", region: "Columbus City Proper (432xx)" },
  { zip: "43229", area: "Northland / Forest Park East", region: "Columbus City Proper (432xx)" },
  { zip: "43230", area: "Gahanna / Jefferson Twp", region: "Columbus City Proper (432xx)" },
  { zip: "43231", area: "Minerva Park / North Columbus", region: "Columbus City Proper (432xx)" },
  { zip: "43232", area: "Southeast Columbus / Brice", region: "Columbus City Proper (432xx)" },
  { zip: "43235", area: "Northwest Columbus / Worthington Hills", region: "Columbus City Proper (432xx)" },
  { zip: "43240", area: "Polaris / Far North Columbus", region: "Columbus City Proper (432xx)" },

  // ---- North & West Columbus Suburbs (430xx — 17 residential ZIPs) ----
  { zip: "43002", area: "Amlin", region: "North & West Suburbs (430xx)" },
  { zip: "43004", area: "Blacklick", region: "North & West Suburbs (430xx)" },
  { zip: "43015", area: "Delaware", region: "North & West Suburbs (430xx)" },
  { zip: "43016", area: "Dublin (South)", region: "North & West Suburbs (430xx)" },
  { zip: "43017", area: "Dublin", region: "North & West Suburbs (430xx)", defaultSchoolZone: "Scottish Corners Elem" },
  { zip: "43021", area: "Galena", region: "North & West Suburbs (430xx)" },
  { zip: "43026", area: "Hilliard", region: "North & West Suburbs (430xx)" },
  { zip: "43035", area: "Lewis Center", region: "North & West Suburbs (430xx)" },
  { zip: "43054", area: "New Albany", region: "North & West Suburbs (430xx)" },
  { zip: "43062", area: "Pataskala", region: "North & West Suburbs (430xx)" },
  { zip: "43064", area: "Plain City", region: "North & West Suburbs (430xx)" },
  { zip: "43065", area: "Powell", region: "North & West Suburbs (430xx)" },
  { zip: "43068", area: "Reynoldsburg", region: "North & West Suburbs (430xx)" },
  { zip: "43074", area: "Sunbury", region: "North & West Suburbs (430xx)" },
  { zip: "43081", area: "Westerville (South)", region: "North & West Suburbs (430xx)" },
  { zip: "43082", area: "Westerville (North)", region: "North & West Suburbs (430xx)" },
  { zip: "43085", area: "Worthington", region: "North & West Suburbs (430xx)" },

  // ---- South & East Columbus Suburbs (431xx — 9 residential ZIPs) ----
  { zip: "43109", area: "Brice", region: "South & East Suburbs (431xx)" },
  { zip: "43110", area: "Canal Winchester", region: "South & East Suburbs (431xx)" },
  { zip: "43119", area: "Galloway", region: "South & East Suburbs (431xx)" },
  { zip: "43123", area: "Grove City", region: "South & East Suburbs (431xx)" },
  { zip: "43125", area: "Groveport", region: "South & East Suburbs (431xx)" },
  { zip: "43126", area: "Harrisburg", region: "South & East Suburbs (431xx)" },
  { zip: "43137", area: "Lockbourne / Commercial Point", region: "South & East Suburbs (431xx)" },
  { zip: "43146", area: "Orient / SW Franklin", region: "South & East Suburbs (431xx)" },
  { zip: "43147", area: "Pickerington", region: "South & East Suburbs (431xx)" },
] as const;

export const COLUMBUS_METRO_ZIP_LIST: string[] = COLUMBUS_METRO_ZIPS.map((z) => z.zip);

export const COLUMBUS_CITY_ZIP_LIST: string[] = COLUMBUS_METRO_ZIPS.filter(
  (z) => z.region === "Columbus City Proper (432xx)"
).map((z) => z.zip);

const COLUMBUS_ZIP_MAP = new Map<string, ColumbusZipEntry>(
  COLUMBUS_METRO_ZIPS.map((entry) => [entry.zip, entry])
);

export function lookupColumbusZip(zip: string): ColumbusZipEntry | null {
  return COLUMBUS_ZIP_MAP.get(zip.trim()) ?? null;
}

export function isColumbusMetroZip(zip: string): boolean {
  return COLUMBUS_ZIP_MAP.has(zip.trim());
}

/**
 * Formats a sponsor's ZIP coverage list compactly for UI cards and audit logs.
 */
export function formatZipCoverage(zips: string[]): string {
  const unique = Array.from(new Set(zips.map((z) => z.trim()).filter(Boolean)));
  if (unique.length >= COLUMBUS_METRO_ZIP_LIST.length && COLUMBUS_METRO_ZIP_LIST.every((z) => unique.includes(z))) {
    return `All ${COLUMBUS_METRO_ZIP_LIST.length} Columbus Metro ZIPs`;
  }
  if (unique.length >= COLUMBUS_CITY_ZIP_LIST.length && COLUMBUS_CITY_ZIP_LIST.every((z) => unique.includes(z))) {
    const extra = unique.length - COLUMBUS_CITY_ZIP_LIST.length;
    return extra > 0
      ? `All ${COLUMBUS_CITY_ZIP_LIST.length} Columbus 432xx ZIPs + ${extra} suburbs`
      : `All ${COLUMBUS_CITY_ZIP_LIST.length} Columbus 432xx ZIPs`;
  }
  if (unique.length > 6) {
    return `${unique.slice(0, 5).join(", ")} +${unique.length - 5} more`;
  }
  return unique.join(", ");
}

/**
 * Expands user/admin ZIP strings (supports comma/space-separated 5-digit ZIPs,
 * plus shorthand "ALL_COLUMBUS" or "COLUMBUS_CORE").
 */
export function expandZipInput(raw: string): string[] {
  const cleaned = raw.trim().toUpperCase();
  if (cleaned === "ALL_COLUMBUS" || cleaned === "ALL COLUMBUS" || cleaned === "ALL COLUMBUS ZIPS") {
    return [...COLUMBUS_METRO_ZIP_LIST];
  }
  if (cleaned === "COLUMBUS_CORE" || cleaned === "432XX") {
    return [...COLUMBUS_CITY_ZIP_LIST];
  }
  const tokens = raw
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter((s) => /^\d{5}$/.test(s));
  return Array.from(new Set(tokens));
}

export const COLUMBUS_PUBLIC_SPOTS = [
  "Near Park of Roses (Clintonville)",
  "Near Schiller Park (German Village)",
  "Near Goodale Park (Short North)",
  "Near Scioto Mile / Bicentennial Park",
  "Near Coffman Park (Dublin)",
  "Near Fancyburg Park (Upper Arlington)",
  "Near Highbanks Metro Park",
  "Near Inniswood Metro Gardens (Westerville)",
  "Near Creekside Park (Gahanna)",
  "Near Homestead Metro Park (Hilliard)",
  "Near Jeffrey Park (Bexley)",
  "Near Franklin Park Conservatory",
] as const;

const ZIP_SPOT_PRESETS: Record<string, readonly string[]> = {
  "43017": ["Near Coffman Park", "Near Bridge Park Plaza", "Near Scioto Park", "Near Avery Park"],
  "43016": ["Near Coffman Park", "Near Emerald Fields", "Near Scioto Park", "Near Dublin Library Lawn"],
  "43214": ["Near Park of Roses", "Near Whetstone Park", "Near Como Park", "Near Clintonville Library"],
  "43202": ["Near Park of Roses", "Near Whetstone Park", "Near Glen Echo Park", "Near Tuttle Park"],
  "43206": ["Near Schiller Park", "Near Scioto Audubon Metro Park", "Near Livingston Park", "Near Bicentennial Park"],
  "43215": ["Near Goodale Park", "Near Scioto Mile / Bicentennial Park", "Near Columbus Commons", "Near Main Library Lawn"],
  "43201": ["Near Goodale Park", "Near Weinland Park", "Near Thompson Park", "Near Scioto Mile"],
  "43212": ["Near Pierce Field (Grandview)", "Near Wyman Woods", "Near Goodale Park", "Near Quarry Trails Metro Park"],
  "43220": ["Near Fancyburg Park", "Near Thompson Park", "Near Sunny 95 Park", "Near Griggs Reservoir"],
  "43221": ["Near Northam Park", "Near Fancyburg Park", "Near Quarry Trails Metro Park", "Near Tremont Library Lawn"],
  "43209": ["Near Jeffrey Park (Bexley)", "Near Franklin Park Conservatory", "Near Schneider Park", "Near Wolfe Park"],
  "43230": ["Near Creekside Park (Gahanna)", "Near Friendship Park", "Near Academy Park", "Near Blendon Woods"],
  "43081": ["Near Inniswood Metro Gardens", "Near Sharon Woods Metro Park", "Near Huber Park", "Near Alum Creek Park"],
  "43082": ["Near Alum Creek Park North", "Near Highbanks Metro Park", "Near Inniswood Metro Gardens", "Near Westerville Library"],
  "43085": ["Near Worthington Village Green", "Near Olentangy Parklands", "Near Highbanks Metro Park", "Near Selby Park"],
  "43065": ["Near Adventure Park (Powell)", "Near Village Green Park", "Near Highbanks Metro Park", "Near Liberty Park"],
  "43026": ["Near Homestead Metro Park", "Near Roger A. Reynolds Park", "Near Heritage Rail Trail", "Near Quarry Trails"],
  "43054": ["Near Rose Run Park (New Albany)", "Near Bevelhymer Park", "Near Rocky Fork Metro Park", "Near Blendon Woods"],
  "43123": ["Near Fryer Park (Grove City)", "Near Battelle Darby Creek", "Near Scioto Grove Metro Park", "Near Town Center Park"],
  "43147": ["Near Sycamore Creek Park", "Near Victory Park (Pickerington)", "Near Pickerington Ponds", "Near Blacklick Woods"],
};

export function getPublicSpotsForZip(zipCode?: string): readonly string[] {
  const z = (zipCode || "").trim();
  if (z && ZIP_SPOT_PRESETS[z]) {
    return ZIP_SPOT_PRESETS[z];
  }
  return COLUMBUS_PUBLIC_SPOTS.slice(0, 6);
}
