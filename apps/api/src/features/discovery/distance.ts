const EARTH_RADIUS_M = 6_371_000;
/** Upper limit in metres for each band after "same area", in the order of DISTANCE_BANDS. */
const LIMITS = [5_000, 15_000, 50_000];

type Point = { latitude: number; longitude: number };

/** Great-circle distance between two locality centres, in metres. */
export function metresBetween(a: Point, b: Point) {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/** Index into DISTANCE_BANDS, or null when too far to be shown at all. */
export function bandFor(metres: number, samePlace: boolean): number | null {
  if (samePlace) return 0;
  const index = LIMITS.findIndex((limit) => metres <= limit);
  return index === -1 ? null : index + 1;
}
