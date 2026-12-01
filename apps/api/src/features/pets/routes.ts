import {
  BREEDING_NOTICE,
  breedingIntentSchema,
  createPetSchema,
  DISCOVERY_NOTICE,
  fieldsNotForSpecies,
  MAX_PETS_PER_OWNER,
  socialIntentSchema,
  updatePetSchema,
} from '@pet/types';
import { Router, type Request } from 'express';
import { prisma } from '../../db';
import type { Prisma } from '../../generated/prisma/client';
import { HttpError, notFound, parse, uuidParam } from '../../lib/http';
import { requireAuth, requireEditable } from '../auth/session';

const withRelations = {
  intents: {
    orderBy: { intent: 'asc' },
    select: { intent: true, discoveryEnabled: true, eligibilityStatus: true, noticeVersion: true, ownerConsentAt: true },
  },
  media: { orderBy: { createdAt: 'asc' }, select: { id: true, moderationStatus: true } },
} satisfies Prisma.PetInclude;

/** The owner's own view. There is no public pet view yet. */
function toOwnerPet({ ownerId, deletedAt, dateOfBirth, media, ...pet }: Prisma.PetGetPayload<{ include: typeof withRelations }>) {
  return { ...pet, dateOfBirth: dateOfBirth?.toISOString().slice(0, 10) ?? null, photos: media };
}

const toDate = (value: string | null | undefined) => (value ? new Date(`${value}T00:00:00Z`) : value);

/** Another owner's pet, a deleted pet, and a missing one all look the same. */
async function findOwnPet(req: Request) {
  const pet = await prisma.pet.findFirst({
    where: { id: uuidParam(req.params.petId), ownerId: req.user!.id, deletedAt: null },
    include: withRelations,
  });
  if (!pet) throw notFound();
  return pet;
}

function assertFitsSpecies(species: string, input: Parameters<typeof fieldsNotForSpecies>[1]) {
  const wrong = fieldsNotForSpecies(species, input);
  if (wrong.length) {
    const fields = wrong.map((path) => ({ path, message: 'This does not apply to this species.' }));
    throw new HttpError(400, 'VALIDATION_ERROR', 'Please review the submitted information.', fields);
  }
}

export function createPetsRouter() {
  const router = Router();

  router.get('/pets', requireAuth, async (req, res) => {
    // Bounded by MAX_PETS_PER_OWNER, so no pagination.
    const pets = await prisma.pet.findMany({
      where: { ownerId: req.user!.id, deletedAt: null },
      orderBy: { createdAt: 'asc' },
      include: withRelations,
    });
    res.json({ data: pets.map(toOwnerPet) });
  });

  router.post('/pets', requireAuth, requireEditable, async (req, res) => {
    const input = parse(createPetSchema, req.body);
    assertFitsSpecies(input.species, input);
    const ownerId = req.user!.id;
    const pet = await prisma.$transaction(async (tx) => {
      // The row lock makes simultaneous creates take turns, so the cap holds.
      await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${ownerId}::uuid FOR UPDATE`;
      if ((await tx.pet.count({ where: { ownerId, deletedAt: null } })) >= MAX_PETS_PER_OWNER) {
        throw new HttpError(409, 'PET_LIMIT', `An account can have up to ${MAX_PETS_PER_OWNER} pets.`);
      }
      return tx.pet.create({ data: { ...input, ownerId, dateOfBirth: toDate(input.dateOfBirth) }, include: withRelations });
    });
    res.status(201).json({ data: toOwnerPet(pet) });
  });

  router.get('/pets/:petId', requireAuth, async (req, res) => {
    res.json({ data: toOwnerPet(await findOwnPet(req)) });
  });

  router.patch('/pets/:petId', requireAuth, requireEditable, async (req, res) => {
    const pet = await findOwnPet(req);
    const input = parse(updatePetSchema, req.body);
    assertFitsSpecies(pet.species, input);
    const updated = await prisma.pet.update({
      where: { id: pet.id, deletedAt: null },
      data: { ...input, dateOfBirth: toDate(input.dateOfBirth) },
      include: withRelations,
    });
    res.json({ data: toOwnerPet(updated) });
  });

  // Soft delete: rows and files are kept until a retention policy exists (doc 20, ADR-006).
  router.delete('/pets/:petId', requireAuth, requireEditable, async (req, res) => {
    const { id } = await findOwnPet(req);
    await prisma.pet.update({
      where: { id },
      data: { deletedAt: new Date(), intents: { updateMany: { where: {}, data: { discoveryEnabled: false } } } },
    });
    res.status(204).end();
  });

  router.put('/pets/:petId/intents/:intent', requireAuth, requireEditable, async (req, res) => {
    const { id: petId } = await findOwnPet(req);
    const now = new Date();
    let intent: 'SOCIAL' | 'BREEDING';
    let consent: { ownerConsentAt: Date; discoveryEnabled: boolean; noticeVersion?: string };
    if (req.params.intent === 'SOCIAL') {
      intent = 'SOCIAL';
      const { discoveryEnabled } = parse(socialIntentSchema, req.body);
      // The schema requires the acknowledgement when offering, so record which notice was shown.
      consent = { ownerConsentAt: now, discoveryEnabled, ...(discoveryEnabled ? { noticeVersion: DISCOVERY_NOTICE.version } : {}) };
    } else if (req.params.intent === 'BREEDING') {
      parse(breedingIntentSchema, req.body);
      intent = 'BREEDING';
      consent = { ownerConsentAt: now, discoveryEnabled: false, noticeVersion: BREEDING_NOTICE.version };
    } else {
      throw notFound();
    }
    await prisma.petIntent.upsert({
      where: { petId_intent: { petId, intent } },
      // Eligibility is set once, on creation: acknowledging again must not undo a review decision.
      create: { petId, intent, ...consent, eligibilityStatus: intent === 'BREEDING' ? 'REVIEW_REQUIRED' : null },
      update: consent,
    });
    res.json({ data: toOwnerPet(await findOwnPet(req)) });
  });

  router.delete('/pets/:petId/intents/:intent', requireAuth, requireEditable, async (req, res) => {
    const { id: petId } = await findOwnPet(req);
    const intent = req.params.intent;
    if (intent !== 'SOCIAL' && intent !== 'BREEDING') throw notFound();
    await prisma.petIntent.deleteMany({ where: { petId, intent } });
    res.json({ data: toOwnerPet(await findOwnPet(req)) });
  });

  return router;
}
