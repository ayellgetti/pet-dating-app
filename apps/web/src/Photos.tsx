import { api, upload } from '@pet/client';
import { Alert, Button } from '@pet/ui';
import { useMutation } from '@tanstack/react-query';
import { useId } from 'react';
import type { Media } from './session';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

export const REVIEW: Record<Media['moderationStatus'], string> = {
  PENDING: 'Waiting for review. Only you can see it.',
  APPROVED: 'Approved.',
  REJECTED: 'Rejected by a moderator. Others cannot see it.',
};

export const ACCEPT = TYPES.join(',');

/** Uploading and removing one's own photos, with the checks shared by every picture control. */
export function usePhotoChanges(uploadPath: string, onChange: () => unknown) {
  const add = useMutation({
    mutationFn: async (file: File) => {
      // Checked here for a quick answer. The API checks the real file contents again.
      if (!TYPES.includes(file.type)) throw new Error('Choose a JPEG, PNG or WebP image.');
      if (file.size > MAX_BYTES) throw new Error('Choose an image smaller than 5 MB.');
      await upload(uploadPath, file);
    },
    onSuccess: onChange,
  });
  const remove = useMutation({ mutationFn: (photoId: string) => api(`/media/${photoId}`, undefined, 'DELETE'), onSuccess: onChange });
  const choose = (input: HTMLInputElement) => {
    const file = input.files?.[0];
    // Cleared so that choosing the same file again still counts as a change.
    input.value = '';
    if (file) add.mutate(file);
  };
  return { add, remove, choose };
}

/** Says how the last upload or removal went. */
export function PhotoStatus({ add, remove }: ReturnType<typeof usePhotoChanges>) {
  return (
    <>
      {add.isPending && <p role="status">Uploading…</p>}
      {add.isSuccess && <Alert tone="success">Photo uploaded. A moderator will review it.</Alert>}
      {(add.error ?? remove.error) && <Alert tone="error">{(add.error ?? remove.error)!.message}</Alert>}
    </>
  );
}

/** Shows uploaded photos with their review state, and uploads or removes them. */
export function Photos({
  photos,
  uploadPath,
  alt,
  disabled,
  onChange,
}: {
  photos: Media[];
  uploadPath: string;
  /** Describes the photos for screen readers, for example "Photo of Biscuit". */
  alt: string;
  disabled: boolean;
  onChange: () => unknown;
}) {
  const id = useId();
  const changes = usePhotoChanges(uploadPath, onChange);
  const { add, remove } = changes;

  return (
    <div className="flex flex-col gap-3">
      {!photos.length && <p>No photo yet.</p>}
      <ul className="grid grid-cols-2 gap-3">
        {photos.map((photo, index) => (
          <li key={photo.id} className="flex flex-col gap-2">
            <img src={`/api/media/${photo.id}`} alt={`${alt} ${index + 1}`} className="aspect-square w-full rounded-2xl object-cover" />
            <p className="text-sm">{REVIEW[photo.moderationStatus]}</p>
            <Button
              variant="destructive"
              disabled={disabled}
              loading={remove.isPending && remove.variables === photo.id}
              onClick={() => window.confirm('Remove this photo?') && remove.mutate(photo.id)}
              aria-label={`Remove ${alt.toLowerCase()} ${index + 1}`}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      <label htmlFor={id} className="font-medium">
        Add a photo (JPEG, PNG or WebP, up to 5 MB)
      </label>
      <input
        id={id}
        type="file"
        className="text-sm file:mr-3 file:min-h-11 file:rounded-full file:border-0 file:bg-primary-soft file:px-5 file:font-semibold file:text-primary-strong"
        accept={ACCEPT}
        disabled={disabled || add.isPending}
        onChange={(event) => changes.choose(event.target)}
      />
      <PhotoStatus {...changes} />
    </div>
  );
}
