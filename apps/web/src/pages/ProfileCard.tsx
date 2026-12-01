import type { PublicProfile } from '../session';

/** An owner as other people see them. */
export function ProfileCard({ profile }: { profile: PublicProfile }) {
  const place = [profile.locality, profile.city, profile.region].filter(Boolean).join(', ');
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      {profile.avatarId && (
        <img src={`/api/media/${profile.avatarId}`} alt={`${profile.displayName}'s profile photo`} className="h-32 w-32 rounded-full object-cover shadow-soft ring-4 ring-primary-soft" />
      )}
      <p className="text-xl font-bold">{profile.displayName}</p>
      {place && <p className="text-muted">{place}</p>}
      {profile.bio && <p className="whitespace-pre-line">{profile.bio}</p>}
    </div>
  );
}
