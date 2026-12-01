import { LIKES_PER_DAY, MESSAGES_PER_MINUTE, pageQuerySchema, reactionSchema, sendMessageSchema } from '@pet/types';
import { Router, type Request, type Response } from 'express';
import { prisma } from '../../db';
import type { Prisma, ReactionAction } from '../../generated/prisma/client';
import { HttpError, notFound, parse, rateLimit, uuidParam } from '../../lib/http';
import { pageArgs, toPage } from '../../lib/pagination';
import { requireAuth } from '../auth/session';
import { bandBetween, cardSelect, toCard } from '../discovery/card';
import { discoverableBy, loadSearcher, requireActive, visibleMatches } from '../discovery/eligibility';
import { cancelOrphanedMeetups } from '../meetups/close';
import { notify } from '../notifications/notify';

const alreadyMatched = () => new HttpError(409, 'ALREADY_MATCHED', 'You are already matched with this pet.');
const pairOf = (a: string, b: string) => (a < b ? { petAId: a, petBId: b } : { petAId: b, petBId: a });

/** Both pets, in id order, so that everything deciding about one pair takes turns. */
const lockPets = (tx: Prisma.TransactionClient, a: string, b: string) =>
  tx.$queryRaw`SELECT 1 FROM pets WHERE id IN (${a}::uuid, ${b}::uuid) ORDER BY id FOR UPDATE`;

type Side = { petId: string; ownerId: string };

/** Records a decision and, when both sides like each other, the match and its notifications. */
async function decide(tx: Prisma.TransactionClient, me: Side, them: Side, action: ReactionAction) {
  // Locks, always in this order: my account (for the daily cap), then both pets by id, so that two
  // likes arriving together take turns and the second one sees the first. NO KEY, because writing a
  // row that points at an account (a match, a notice) must not wait for it, or two owners deadlock.
  await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${me.ownerId}::uuid FOR NO KEY UPDATE`;
  await lockPets(tx, me.petId, them.petId);

  const pair = pairOf(me.petId, them.petId);
  const match = await tx.match.findUnique({ where: { petAId_petBId_intent: { ...pair, intent: 'SOCIAL' } } });
  if (match && action !== 'LIKE') throw alreadyMatched();

  const key = { actorPetId: me.petId, targetPetId: them.petId, intent: 'SOCIAL' as const };
  const where = { actorPetId_targetPetId_intent: key };
  const current = await tx.reaction.findUnique({ where, select: { action: true } });
  // Repeating a decision changes nothing, so it does not count against the cap either.
  if (current?.action !== action) {
    if (action === 'LIKE') {
      // Older entries no longer matter, so they are not kept.
      await tx.likeEvent.deleteMany({ where: { ownerId: me.ownerId, createdAt: { lte: new Date(Date.now() - 86_400_000) } } });
      if ((await tx.likeEvent.count({ where: { ownerId: me.ownerId } })) >= LIKES_PER_DAY) {
        throw new HttpError(429, 'LIKE_LIMIT', 'You have reached the daily limit of likes. Try again tomorrow.');
      }
      await tx.likeEvent.create({ data: { ownerId: me.ownerId } });
    }
    await tx.reaction.upsert({ where, create: { ...key, actorOwnerId: me.ownerId, action }, update: { action } });
  }

  if (match) return match.status === 'ACTIVE' ? match.id : null;
  if (action !== 'LIKE') return null;
  const liked = await tx.reaction.findFirst({
    where: { actorPetId: them.petId, targetPetId: me.petId, intent: 'SOCIAL', action: 'LIKE' },
    select: { id: true },
  });
  if (!liked) return null;

  const [a, b] = pair.petAId === me.petId ? [me, them] : [them, me];
  const created = await tx.match.create({ data: { ...pair, ownerAId: a.ownerId, ownerBId: b.ownerId, intent: 'SOCIAL' } });
  await notify(tx, 'MATCH_CREATED', created.id, [me.ownerId, them.ownerId]);
  return created.id;
}

/** The match, if this owner is in it and may still use it. */
async function findMatch(db: Prisma.TransactionClient, matchId: string, viewerId: string) {
  const match = await db.match.findFirst({
    where: { AND: [{ id: matchId }, visibleMatches(viewerId)] },
    select: { ownerAId: true, ownerBId: true },
  });
  if (!match) throw notFound();
  return match;
}

const toMessage = ({ senderOwnerId, ...message }: Prisma.MessageGetPayload<{ select: typeof messageSelect }>, viewerId: string) => ({
  ...message,
  mine: senderOwnerId === viewerId,
});
const messageSelect = { id: true, senderOwnerId: true, body: true, createdAt: true } satisfies Prisma.MessageSelect;

function react(action: ReactionAction) {
  return async (req: Request, res: Response) => {
    const viewerId = req.user!.id;
    const { pet, locality } = await loadSearcher(req.user!, uuidParam(req.params.petId));
    const { targetPetId } = parse(reactionSchema, req.body);
    // The same rules as search: a pet that could not be found cannot be decided on by guessing its id.
    const target = await prisma.pet.findFirst({
      where: { AND: [discoverableBy(viewerId), { id: targetPetId, species: pet.species }] },
      select: { ownerId: true, owner: { select: { profile: { select: { locality: true } } } } },
    });
    if (!target || bandBetween(locality, target.owner.profile?.locality) === null) throw notFound();
    const matchId = await prisma.$transaction((tx) =>
      decide(tx, { petId: pet.id, ownerId: viewerId }, { petId: targetPetId, ownerId: target.ownerId }, action),
    );
    res.json({ data: { action, matchId } });
  };
}

/** What a notice may show of the other pet: its name and first approved photo. */
const noticePet = {
  name: true,
  media: { where: { moderationStatus: 'APPROVED' }, orderBy: { createdAt: 'asc' }, take: 1, select: { id: true } },
} satisfies Prisma.PetSelect;

const matchSelect = {
  id: true,
  createdAt: true,
  intent: true,
  ownerAId: true,
  petA: { select: cardSelect },
  petB: { select: cardSelect },
  // For the list of conversations: the latest message only.
  messages: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1, select: { body: true, createdAt: true, senderOwnerId: true } },
} satisfies Prisma.MatchSelect;

const PREVIEW_LENGTH = 140;

function toMatch({ id, createdAt, intent, ownerAId, petA, petB, messages }: Prisma.MatchGetPayload<{ select: typeof matchSelect }>, viewerId: string) {
  const [mine, theirs] = ownerAId === viewerId ? [petA, petB] : [petB, petA];
  const band = bandBetween(mine.owner.profile?.locality, theirs.owner.profile?.locality);
  const [last] = messages;
  // Cut by characters, not code units, so an emoji is never split.
  const lastMessage = last
    ? { body: Array.from(last.body).slice(0, PREVIEW_LENGTH).join(''), createdAt: last.createdAt, mine: last.senderOwnerId === viewerId }
    : null;
  return { matchId: id, createdAt, intent, myPetId: mine.id, pet: toCard(theirs, band, mine.temperament), lastMessage };
}

export function createMatchingRouter() {
  const router = Router();
  const reactionLimit = rateLimit(60, 60_000);
  const messageLimit = rateLimit(60, 60_000);

  router.post('/pets/:petId/like', reactionLimit, requireAuth, react('LIKE'));
  router.post('/pets/:petId/pass', reactionLimit, requireAuth, react('PASS'));
  router.post('/pets/:petId/save', reactionLimit, requireAuth, react('SAVE'));

  // Taking a decision back is allowed even when the other pet is no longer discoverable.
  router.delete('/pets/:petId/reactions/:targetPetId', reactionLimit, requireAuth, async (req, res) => {
    const petId = uuidParam(req.params.petId);
    const targetPetId = uuidParam(req.params.targetPetId);
    if (!(await prisma.pet.findFirst({ where: { id: petId, ownerId: req.user!.id, deletedAt: null }, select: { id: true } }))) {
      throw notFound();
    }
    await prisma.$transaction(async (tx) => {
      // Locked, so the other side's like cannot create the match between this check and the removal.
      await lockPets(tx, petId, targetPetId);
      if (await tx.match.findFirst({ where: { ...pairOf(petId, targetPetId), intent: 'SOCIAL' }, select: { id: true } })) {
        throw alreadyMatched();
      }
      await tx.reaction.deleteMany({ where: { actorPetId: petId, targetPetId } });
    });
    res.status(204).end();
  });

  router.get('/pets/:petId/saved', requireAuth, async (req, res) => {
    const viewerId = req.user!.id;
    const { pet, locality } = await loadSearcher(req.user!, uuidParam(req.params.petId));
    const { cursor } = parse(pageQuerySchema, req.query);
    const rows = await prisma.reaction.findMany({
      where: { actorPetId: pet.id, action: 'SAVE', targetPet: { AND: [discoverableBy(viewerId), { species: pet.species }] } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(cursor),
      select: { id: true, targetPet: { select: cardSelect } },
    });
    const { data, meta } = toPage(rows, (r) => r.id, cursor);
    const cards = data.flatMap(({ targetPet }) => {
      const band = bandBetween(locality, targetPet.owner.profile?.locality);
      return band === null ? [] : [toCard(targetPet, band, pet.temperament)];
    });
    res.json({ data: cards, meta });
  });

  router.get('/matches', requireAuth, async (req, res) => {
    requireActive(req.user!);
    const { cursor } = parse(pageQuerySchema, req.query);
    const rows = await prisma.match.findMany({
      where: visibleMatches(req.user!.id),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(cursor),
      select: matchSelect,
    });
    const { data, meta } = toPage(rows, (m) => m.id, cursor);
    res.json({ data: data.map((m) => toMatch(m, req.user!.id)), meta });
  });

  router.get('/matches/:matchId', requireAuth, async (req, res) => {
    requireActive(req.user!);
    const match = await prisma.match.findFirst({
      where: { AND: [{ id: uuidParam(req.params.matchId) }, visibleMatches(req.user!.id)] },
      select: matchSelect,
    });
    if (!match) throw notFound();
    res.json({ data: toMatch(match, req.user!.id) });
  });

  // Ending a match is a safety action: any account may do it, even when the match is already hidden.
  router.post('/matches/:matchId/unmatch', reactionLimit, requireAuth, async (req, res) => {
    const userId = req.user!.id;
    const mine = { id: uuidParam(req.params.matchId), OR: [{ ownerAId: userId }, { ownerBId: userId }] };
    if (!(await prisma.match.findFirst({ where: mine, select: { id: true } }))) throw notFound();
    await prisma.match.updateMany({ where: { ...mine, status: 'ACTIVE' }, data: { status: 'ENDED', endedAt: new Date() } });
    await cancelOrphanedMeetups(userId);
    res.status(204).end();
  });

  // Newest first: the first page is what to refresh, further pages are older. Staff have no route to messages.
  router.get('/matches/:matchId/messages', requireAuth, async (req, res) => {
    requireActive(req.user!);
    const matchId = uuidParam(req.params.matchId);
    const { cursor } = parse(pageQuerySchema, req.query);
    await findMatch(prisma, matchId, req.user!.id);
    const rows = await prisma.message.findMany({
      where: { matchId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(cursor),
      select: messageSelect,
    });
    const { data, meta } = toPage(rows, (m) => m.id, cursor);
    res.json({ data: data.map((m) => toMessage(m, req.user!.id)), meta });
  });

  router.post('/matches/:matchId/messages', messageLimit, requireAuth, async (req, res) => {
    requireActive(req.user!);
    const matchId = uuidParam(req.params.matchId);
    const { body } = parse(sendMessageSchema, req.body);
    const senderOwnerId = req.user!.id;
    const message = await prisma.$transaction(async (tx) => {
      // My account first (for the cap), then the match, so an unmatch in progress is waited for.
      // NO KEY: the other owner's notice points at their account, which they may have locked to send too.
      await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${senderOwnerId}::uuid FOR NO KEY UPDATE`;
      await tx.$queryRaw`SELECT 1 FROM matches WHERE id = ${matchId}::uuid FOR NO KEY UPDATE`;
      const { ownerAId, ownerBId } = await findMatch(tx, matchId, senderOwnerId);
      const recent = await tx.message.count({ where: { senderOwnerId, createdAt: { gt: new Date(Date.now() - 60_000) } } });
      if (recent >= MESSAGES_PER_MINUTE) {
        throw new HttpError(429, 'MESSAGE_LIMIT', 'You are sending messages too quickly. Wait a moment and try again.');
      }
      await notify(tx, 'MESSAGE_RECEIVED', matchId, [ownerAId === senderOwnerId ? ownerBId : ownerAId]);
      return tx.message.create({ data: { matchId, senderOwnerId, body }, select: messageSelect });
    });
    res.status(201).json({ data: toMessage(message, senderOwnerId) });
  });

  // A notification is shown only while its match is. A cancelled meetup is the exception, and then
  // says nothing about the match.
  router.get('/notifications', requireAuth, async (req, res) => {
    requireActive(req.user!);
    const ownerId = req.user!.id;
    const { cursor } = parse(pageQuerySchema, req.query);
    // A plan can stop being possible without anyone calling the API, so this is also where that is noticed.
    await cancelOrphanedMeetups(ownerId);
    const rows = await prisma.notification.findMany({
      where: { ownerId, OR: [{ match: visibleMatches(ownerId) }, { type: 'MEETUP_CANCELLED' }] },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(cursor),
      select: { id: true, type: true, matchId: true, readAt: true, createdAt: true },
    });
    const { data, meta } = toPage(rows, (n) => n.id, cursor);
    const shown = await prisma.match.findMany({
      where: { AND: [{ id: { in: data.map((n) => n.matchId) } }, visibleMatches(ownerId)] },
      select: { id: true, ownerAId: true, petA: { select: noticePet }, petB: { select: noticePet } },
    });
    const others = new Map(shown.map((m) => [m.id, m.ownerAId === ownerId ? m.petB : m.petA]));
    res.json({
      data: data.map((n) => {
        const pet = others.get(n.matchId);
        return { ...n, matchId: pet ? n.matchId : null, petName: pet?.name ?? null, petPhotoId: pet?.media[0]?.id ?? null };
      }),
      meta,
    });
  });

  router.post('/notifications/:id/read', requireAuth, async (req, res) => {
    const { count } = await prisma.notification.updateMany({
      where: { id: uuidParam(req.params.id), ownerId: req.user!.id },
      data: { readAt: new Date() },
    });
    if (!count) throw notFound();
    res.status(204).end();
  });

  return router;
}
