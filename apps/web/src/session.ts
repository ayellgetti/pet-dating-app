import { useSessionUser } from '@pet/client';

export type Media = { id: string; moderationStatus: 'PENDING' | 'APPROVED' | 'REJECTED' };
export type PublicProfile = {
  id: string;
  displayName: string;
  bio: string | null;
  avatarId?: string;
  countryCode?: string | null;
  region?: string | null;
  cityOrArea?: string | null;
};
export type Me = {
  id: string;
  email: string;
  status: string;
  emailVerified: boolean;
  deletionRequestedAt: string | null;
  displayName: string;
  bio: string | null;
  countryCode: string | null;
  region: string | null;
  cityOrArea: string | null;
  profileVisible: boolean;
  showLocation: boolean;
  notifyMatches: boolean;
  notifyMessages: boolean;
  notifyMeetups: boolean;
  marketingEmails: boolean;
  avatar: Media | null;
  visibleToOthers: boolean;
  publicPreview: PublicProfile;
};

/** The API refuses writes from other statuses; screens use this to say so up front. */
export const canEdit = (me: Me) => me.status === 'ACTIVE' || me.status === 'RESTRICTED';

export const useMe = () => useSessionUser<Me>();
