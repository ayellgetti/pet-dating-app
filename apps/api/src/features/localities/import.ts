import { LAUNCH_CITIES } from '@pet/types';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import { parseCsv } from './csv';

type Key = { countryCode: string; city: string; name: string };

const COLUMNS = ['city', 'zone', 'name', 'latitude', 'longitude', 'geonameid', 'source', 'source_modified', 'approve'];

/** A rough box around India, to catch swapped or mistyped coordinates. */
const inRange = (value: string, min: number, max: number) => value !== '' && Number(value) >= min && Number(value) <= max;

/**
 * Loads a reviewed locality list. Only rows marked `approve = yes` are imported, and rows marked `no`
 * are switched off. The whole file is checked first: one bad row means nothing changes.
 * `includeUnapproved` is for local development, where no reviewed list may exist yet.
 */
export async function importLocalities(db: PrismaClient, csv: string, { includeUnapproved = false } = {}) {
  const rows = parseCsv(csv);
  const missing = COLUMNS.filter((column) => !rows[0] || !(column in rows[0]));
  if (missing.length) throw new Error(`The file needs a header row with: ${missing.join(', ')}.`);

  const problems: string[] = [];
  const seen = new Set<string>();
  const load: { where: Key; data: Omit<Prisma.LocalityCreateInput, keyof Key> }[] = [];
  const retire: Key[] = [];
  for (const [index, row] of rows.entries()) {
    const line = `Row ${index + 2} (${row.city} ${row.name})`;
    const { city = '', name = '', latitude = '', longitude = '' } = row;
    const approve = row.approve!.toLowerCase();
    const launch = Object.hasOwn(LAUNCH_CITIES, city) ? LAUNCH_CITIES[city] : undefined;
    if (!launch) problems.push(`${line}: "${city}" is not a launch city.`);
    if (!name) problems.push(`${line}: the name is empty.`);
    if (!['', 'yes', 'no'].includes(approve)) problems.push(`${line}: approve must be yes, no or empty.`);
    if (seen.has(`${city}|${name}`)) problems.push(`${line}: listed twice.`);
    seen.add(`${city}|${name}`);
    if (!launch) continue;

    const where = { countryCode: launch.countryCode, city, name };
    if (approve === 'no') retire.push(where);
    const hasPoint = latitude !== '' || longitude !== '';
    if (approve !== 'yes' && !(includeUnapproved && approve === '' && hasPoint)) continue;

    if (!inRange(latitude, 6, 37.5) || !inRange(longitude, 68, 97.5)) problems.push(`${line}: needs a latitude and longitude in India.`);
    if (!row.source) problems.push(`${line}: needs a source.`);
    const date = row.source_modified ? new Date(`${row.source_modified}T00:00:00Z`) : null;
    if (date && Number.isNaN(date.getTime())) problems.push(`${line}: source_modified must be YYYY-MM-DD.`);
    load.push({
      where,
      data: {
        region: launch.region,
        isCityWide: row.zone === 'city-wide',
        latitude: Number(latitude),
        longitude: Number(longitude),
        source: row.source!,
        sourceRef: row.geonameid || null,
        sourceDate: date,
        active: true,
      },
    });
  }
  if (problems.length) throw new Error(`Nothing was imported.\n${problems.join('\n')}`);

  return db.$transaction(async (tx) => {
    const result = { added: 0, updated: 0, switchedOff: 0, notImported: rows.length - load.length };
    for (const { where, data } of load) {
      const key = { countryCode_city_name: where };
      const exists = await tx.locality.findUnique({ where: key, select: { id: true } });
      await tx.locality.upsert({ where: key, create: { ...where, ...data }, update: data });
      result[exists ? 'updated' : 'added']++;
    }
    for (const where of retire) {
      result.switchedOff += (await tx.locality.updateMany({ where: { ...where, active: true }, data: { active: false } })).count;
    }
    return result;
  });
}
