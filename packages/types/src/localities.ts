/** Where discovery launches (doc 20, ADR-015), with the state each city is in. */
export const LAUNCH_CITIES: Record<string, { countryCode: string; region: string }> = {
  Mumbai: { countryCode: 'IN', region: 'Maharashtra' },
  Pune: { countryCode: 'IN', region: 'Maharashtra' },
  Bengaluru: { countryCode: 'IN', region: 'Karnataka' },
};

/** An owner may change locality this many times in any 24 hours. It slows working out where others are. */
export const LOCATION_CHANGES_PER_DAY = 3;

/** A chosen place as the API describes it. `locality` is null when the whole city was chosen. */
export type Place = { countryCode: string; region: string; city: string; locality: string | null };
