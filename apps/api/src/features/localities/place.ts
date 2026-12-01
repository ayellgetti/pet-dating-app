import type { Place } from '@pet/types';
import type { Locality } from '../../generated/prisma/client';

/** The only way a locality is described to clients. Coordinates are deliberately left out. */
export const toPlace = ({ countryCode, region, city, name, isCityWide }: Locality): Place => ({
  countryCode,
  region,
  city,
  locality: isCityWide ? null : name,
});
