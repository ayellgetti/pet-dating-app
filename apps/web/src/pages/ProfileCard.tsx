import type { PublicProfile } from '../session';

/** An owner as other people see them. */
export function ProfileCard({ profile }: { profile: PublicProfile }) {
  const place = [profile.cityOrArea, profile.region, profile.countryCode].filter(Boolean).join(', ');
  return (
    <div className="flex flex-col gap-2">
      {profile.avatarId && (
        <img src={`/api/media/${profile.avatarId}`} alt={`${profile.displayName}'s profile photo`} className="h-32 w-32 rounded-full object-cover" />
      )}
      <p className="font-semibold">{profile.displayName}</p>
      {profile.bio && <p className="whitespace-pre-line">{profile.bio}</p>}
      {place && <p className="text-muted">{place}</p>}
    </div>
  );
}
