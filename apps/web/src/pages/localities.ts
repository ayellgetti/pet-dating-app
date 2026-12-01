import { api } from '@pet/client';
import { useQuery } from '@tanstack/react-query';

export type Locality = { id: string; city: string; name: string; isCityWide: boolean; source: string };

export const placeLabel = (city: string, locality: string | null) => (locality ? `${city}: ${locality}` : `${city} (whole city)`);

/** The places the server offers, shared by the profile and meetup forms. */
export const useLocalities = () => useQuery({ queryKey: ['localities'], queryFn: () => api<Locality[]>('/localities') });
