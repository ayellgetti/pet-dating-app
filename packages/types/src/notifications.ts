/** In-app notices. Each points at a match; none carries names or message text in storage. */
export const NOTIFICATION_TYPES = [
  'MATCH_CREATED',
  'MESSAGE_RECEIVED',
  'MEETUP_PROPOSED',
  'MEETUP_ACCEPTED',
  'MEETUP_DECLINED',
  'MEETUP_RESCHEDULED',
  'MEETUP_CANCELLED',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
