import {
  meetupFeedbackSchema,
  meetupQuerySchema,
  proposeMeetupSchema,
  rescheduleMeetupSchema,
  respondMeetupSchema,
  SAFETY_CHECKLIST,
} from '@pet/types';
import { Router } from 'express';
import { prisma } from '../../db';
import type { Meetup, MeetupAction, Prisma } from '../../generated/prisma/client';
import { HttpError, notFound, parse, rateLimit, uuidParam } from '../../lib/http';
import { pageArgs, toPage } from '../../lib/pagination';
import { requireAuth } from '../auth/session';
import { requireActive, visibleMatches } from '../discovery/eligibility';
import { toPlace } from '../localities/place';
import { notify } from '../notifications/notify';
import { cancelOrphanedMeetups, participatedBy, upcoming } from './close';

const changed = () => new HttpError(409, 'MEETUP_CHANGED', 'This plan has changed or can no longer be updated. Review it again.');

const include = (ownerId: string) =>
  ({
    locality: true,
    feedback: { where: { ownerId }, select: { ownerId: true } },
    match: { select: { ownerAId: true, ownerBId: true, petA: { select: { id: true, name: true } }, petB: { select: { id: true, name: true } } } },
  }) satisfies Prisma.MeetupInclude;

/**
 * A plan as one participant sees it. When the match is gone, the only thing about the other side is an
 * opaque id, so an incident can still be reported after blocking.
 */
async function present(rows: Prisma.MeetupGetPayload<{ include: ReturnType<typeof include> }>[], ownerId: string) {
  const open = await prisma.match.findMany({
    where: { AND: [{ id: { in: rows.map((r) => r.matchId) } }, visibleMatches(ownerId)] },
    select: { id: true },
  });
  const visible = new Set(open.map((m) => m.id));
  return rows.map(({ id, matchId, status, version, startsAt, placeType, proposedById, locality, feedback, match }) => {
    const shown = visible.has(matchId);
    const past = startsAt <= new Date();
    const theirs = match.ownerAId === ownerId ? match.petB : match.petA;
    return {
      id,
      matchId: shown ? matchId : null,
      status,
      version,
      startsAt,
      place: toPlace(locality),
      placeType,
      proposedByMe: proposedById === ownerId,
      awaitingMe: shown && !past && status === 'PROPOSED' && proposedById !== ownerId,
      past,
      pet: shown ? { petId: theirs.id, name: theirs.name } : null,
      otherOwnerId: match.ownerAId === ownerId ? match.ownerBId : match.ownerAId,
      feedbackGiven: feedback.length > 0,
    };
  });
}

async function one(id: string, ownerId: string) {
  const row = await prisma.meetup.findUniqueOrThrow({ where: { id }, include: include(ownerId) });
  return (await present([row], ownerId))[0]!;
}

async function findMine(db: Prisma.TransactionClient, id: string, ownerId: string) {
  const meetup = await db.meetup.findFirst({ where: { AND: [{ id }, participatedBy(ownerId)] } });
  if (!meetup) throw notFound();
  return meetup;
}

/**
 * Everything that changes a match's plans takes this lock, so two changes cannot interleave. NO KEY, so
 * that an automatic cancellation can still write its notice without waiting on this.
 */
const lockMatch = (tx: Prisma.TransactionClient, matchId: string) =>
  tx.$queryRaw`SELECT 1 FROM matches WHERE id = ${matchId}::uuid FOR NO KEY UPDATE`;

async function requireListed(tx: Prisma.TransactionClient, localityId: string) {
  if (!(await tx.locality.findFirst({ where: { id: localityId, active: true }, select: { id: true } }))) {
    const fields = [{ path: 'localityId', message: 'Choose a place from the list.' }];
    throw new HttpError(400, 'VALIDATION_ERROR', 'Please review the submitted information.', fields);
  }
}

/** Writes the transition with the terms as they stood after it, and tells the other owner. */
async function record(tx: Prisma.TransactionClient, meetup: Meetup, actorId: string, action: MeetupAction, safety = false) {
  const { id: meetupId, version, startsAt, localityId, placeType } = meetup;
  const safetyVersion = safety ? SAFETY_CHECKLIST.version : null;
  await tx.meetupEvent.create({ data: { meetupId, actorId, action, version, startsAt, localityId, placeType, safetyVersion } });
  const { ownerAId, ownerBId } = await tx.match.findUniqueOrThrow({ where: { id: meetup.matchId }, select: { ownerAId: true, ownerBId: true } });
  await notify(tx, `MEETUP_${action}`, meetup.matchId, [ownerAId === actorId ? ownerBId : ownerAId]);
}

/** Locks the plan's match and returns the plan as it is now, provided the match is still usable. */
async function lockedForAnswer(tx: Prisma.TransactionClient, id: string, ownerId: string, version: number) {
  await lockMatch(tx, (await findMine(tx, id, ownerId)).matchId);
  const meetup = await findMine(tx, id, ownerId);
  const usable = await tx.meetup.findFirst({
    where: { AND: [{ id, version }, upcoming(), { match: visibleMatches(ownerId) }] },
    select: { id: true },
  });
  if (!usable) throw changed();
  return meetup;
}

export function createMeetupsRouter() {
  const router = Router();
  const limit = rateLimit(60, 60_000);

  router.get('/meetups', requireAuth, async (req, res) => {
    const ownerId = req.user!.id;
    const { cursor, matchId } = parse(meetupQuerySchema, req.query);
    await cancelOrphanedMeetups(ownerId);
    const rows = await prisma.meetup.findMany({
      where: { AND: [participatedBy(ownerId), matchId ? { matchId, match: visibleMatches(ownerId) } : {}] },
      orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(cursor),
      include: include(ownerId),
    });
    const { data, meta } = toPage(rows, (m) => m.id, cursor);
    res.json({ data: await present(data, ownerId), meta });
  });

  router.post('/matches/:matchId/meetups', limit, requireAuth, async (req, res) => {
    requireActive(req.user!);
    const ownerId = req.user!.id;
    const matchId = uuidParam(req.params.matchId);
    const { startsAt, localityId, placeType } = parse(proposeMeetupSchema, req.body);
    const { id } = await prisma.$transaction(async (tx) => {
      await lockMatch(tx, matchId);
      if (!(await tx.match.findFirst({ where: { AND: [{ id: matchId }, visibleMatches(ownerId)] }, select: { id: true } }))) {
        throw notFound();
      }
      if (await tx.meetup.findFirst({ where: { AND: [{ matchId }, upcoming()] }, select: { id: true } })) {
        throw new HttpError(409, 'MEETUP_EXISTS', 'There is already a plan for this match. Change or cancel it first.');
      }
      await requireListed(tx, localityId);
      const meetup = await tx.meetup.create({ data: { matchId, proposedById: ownerId, startsAt: new Date(startsAt), localityId, placeType } });
      await record(tx, meetup, ownerId, 'PROPOSED', true);
      return meetup;
    });
    res.status(201).json({ data: await one(id, ownerId) });
  });

  router.patch('/meetups/:id/respond', limit, requireAuth, async (req, res) => {
    requireActive(req.user!);
    const ownerId = req.user!.id;
    const id = uuidParam(req.params.id);
    const { version, accept } = parse(respondMeetupSchema, req.body);
    await cancelOrphanedMeetups(ownerId);
    await prisma.$transaction(async (tx) => {
      const meetup = await lockedForAnswer(tx, id, ownerId, version);
      // Consent is the other side's: nobody confirms their own proposal.
      if (meetup.status !== 'PROPOSED' || meetup.proposedById === ownerId) throw changed();
      const updated = await tx.meetup.update({ where: { id }, data: { status: accept ? 'CONFIRMED' : 'DECLINED' } });
      await record(tx, updated, ownerId, accept ? 'ACCEPTED' : 'DECLINED', accept);
    });
    res.json({ data: await one(id, ownerId) });
  });

  router.patch('/meetups/:id/reschedule', limit, requireAuth, async (req, res) => {
    requireActive(req.user!);
    const ownerId = req.user!.id;
    const id = uuidParam(req.params.id);
    const { version, startsAt, localityId, placeType } = parse(rescheduleMeetupSchema, req.body);
    await cancelOrphanedMeetups(ownerId);
    await prisma.$transaction(async (tx) => {
      await lockedForAnswer(tx, id, ownerId, version);
      await requireListed(tx, localityId);
      // New terms are a new proposal from this owner, for the other to agree to.
      const updated = await tx.meetup.update({
        where: { id },
        data: { startsAt: new Date(startsAt), localityId, placeType, status: 'PROPOSED', proposedById: ownerId, version: version + 1 },
      });
      await record(tx, updated, ownerId, 'RESCHEDULED', true);
    });
    res.json({ data: await one(id, ownerId) });
  });

  // Calling a meeting off is a safety action: any account may, and no version is needed.
  router.patch('/meetups/:id/cancel', limit, requireAuth, async (req, res) => {
    const ownerId = req.user!.id;
    const id = uuidParam(req.params.id);
    await prisma.$transaction(async (tx) => {
      await lockMatch(tx, (await findMine(tx, id, ownerId)).matchId);
      if ((await findMine(tx, id, ownerId)).status === 'CANCELLED') return;
      const { count } = await tx.meetup.updateMany({ where: { AND: [{ id }, upcoming()] }, data: { status: 'CANCELLED' } });
      if (!count) throw changed();
      await record(tx, await findMine(tx, id, ownerId), ownerId, 'CANCELLED');
    });
    res.json({ data: await one(id, ownerId) });
  });

  // Private to its author. Safety concerns go to moderators through a report.
  router.post('/meetups/:id/feedback', limit, requireAuth, async (req, res) => {
    const ownerId = req.user!.id;
    const meetup = await findMine(prisma, uuidParam(req.params.id), ownerId);
    const input = parse(meetupFeedbackSchema, req.body);
    if (meetup.status !== 'CONFIRMED' || meetup.startsAt > new Date()) throw changed();
    const key = { meetupId: meetup.id, ownerId };
    await prisma.meetupFeedback.upsert({ where: { meetupId_ownerId: key }, create: { ...key, ...input }, update: input });
    res.status(204).end();
  });

  return router;
}
