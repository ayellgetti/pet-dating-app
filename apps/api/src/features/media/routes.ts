import { MAX_PHOTOS_PER_PET } from '@pet/types';
import express, { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { prisma } from '../../db';
import type { Prisma } from '../../generated/prisma/client';
import { HttpError, notFound, rateLimit, uuidParam } from '../../lib/http';
import { requireAuth, requireEditable } from '../auth/session';
import { discoverableBy, visibleMatches } from '../discovery/eligibility';
import { approvedAvatarId, findShownProfile } from './avatar';
import { removeFile, saveFile, sendStoredImage, toSafeJpeg } from './storage';

const imageBody = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '5mb' });

/** Processes and stores an upload. `claim` runs in the transaction that records it and may refuse. */
async function storeUpload(
  body: unknown,
  record: { ownerId: string; petId?: string; kind: 'AVATAR' | 'PET_PHOTO' },
  claim: (tx: Prisma.TransactionClient) => Promise<void>,
) {
  const { data, info } = await toSafeJpeg(body);
  const id = randomUUID();
  await saveFile(id, data);
  try {
    return await prisma.$transaction(async (tx) => {
      await claim(tx);
      return tx.media.create({
        data: { id, ...record, width: info.width, height: info.height, sizeBytes: data.length },
        select: { id: true, moderationStatus: true, width: true, height: true },
      });
    });
  } catch (error) {
    await removeFile(id);
    throw error;
  }
}

export function createMediaRouter() {
  const router = Router();
  const uploadLimit = rateLimit(30, 60_000);
  // Sign-in is checked before the body is read, so strangers cannot make the server buffer files.
  const upload = [uploadLimit, requireAuth, requireEditable, imageBody] as const;

  router.post('/pets/:petId/media', ...upload, async (req, res) => {
    const ownerId = req.user!.id;
    const petId = uuidParam(req.params.petId);
    const ownPet = { id: petId, ownerId, deletedAt: null };
    // Checked before the image work, and again under a lock below.
    if (!(await prisma.pet.findFirst({ where: ownPet, select: { id: true } }))) throw notFound();
    const media = await storeUpload(req.body, { ownerId, petId, kind: 'PET_PHOTO' }, async (tx) => {
      // The row lock makes simultaneous uploads take turns, so the cap holds.
      await tx.$queryRaw`SELECT 1 FROM pets WHERE id = ${petId}::uuid FOR UPDATE`;
      if (!(await tx.pet.findFirst({ where: ownPet, select: { id: true } }))) throw notFound();
      if ((await tx.media.count({ where: { petId } })) >= MAX_PHOTOS_PER_PET) {
        throw new HttpError(409, 'PHOTO_LIMIT', `A pet can have up to ${MAX_PHOTOS_PER_PET} photos. Delete one first.`);
      }
    });
    res.status(201).json({ data: media });
  });

  router.post('/me/avatar', ...upload, async (req, res) => {
    const ownerId = req.user!.id;
    let replaced: string[] = [];
    const media = await storeUpload(req.body, { ownerId, kind: 'AVATAR' }, async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${ownerId}::uuid FOR UPDATE`;
      // Only one avatar waits for review at a time. The approved one stays until a newer one is approved.
      const waiting = { ownerId, kind: 'AVATAR', moderationStatus: 'PENDING' } as const;
      replaced = (await tx.media.findMany({ where: waiting, select: { id: true } })).map((m) => m.id);
      await tx.media.deleteMany({ where: waiting });
    });
    await Promise.all(replaced.map(removeFile));
    res.status(201).json({ data: media });
  });

  // Owners read their own files in any review state. Other active owners get a currently public avatar,
  // or an approved photo of a pet they can discover or are matched with.
  router.get('/media/:id', requireAuth, async (req, res) => {
    const media = await prisma.media.findUnique({
      where: { id: uuidParam(req.params.id) },
      select: { id: true, ownerId: true, petId: true, kind: true, moderationStatus: true, pet: { select: { deletedAt: true } } },
    });
    if (!media || media.pet?.deletedAt) throw notFound();
    const viewerId = req.user!.id;
    const publicAvatar = async () =>
      (await approvedAvatarId(media.ownerId)) === media.id && !!(await findShownProfile(media.ownerId, viewerId));
    // A pet photo needs approval, and either the pet being discoverable or the viewer being matched with it.
    const petPhoto = async () => {
      if (media.moderationStatus !== 'APPROVED') return false;
      const petId = media.petId!;
      if (await prisma.pet.findFirst({ where: { AND: [{ id: petId }, discoverableBy(viewerId)] }, select: { id: true } })) return true;
      const theirs = { OR: [{ petAId: petId, ownerBId: viewerId }, { petBId: petId, ownerAId: viewerId }] };
      return !!(await prisma.match.findFirst({ where: { AND: [theirs, visibleMatches(viewerId)] }, select: { id: true } }));
    };
    const allowed =
      media.ownerId === viewerId ||
      (req.user!.status === 'ACTIVE' && (media.kind === 'AVATAR' ? await publicAvatar() : await petPhoto()));
    if (!allowed) throw notFound();
    await sendStoredImage(res, media.id);
  });

  router.delete('/media/:id', requireAuth, requireEditable, async (req, res) => {
    const id = uuidParam(req.params.id);
    const { count } = await prisma.media.deleteMany({ where: { id, ownerId: req.user!.id } });
    if (!count) throw notFound();
    await removeFile(id);
    res.status(204).end();
  });

  return router;
}
