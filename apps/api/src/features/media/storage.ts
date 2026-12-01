import type { Response } from 'express';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { HttpError, notFound } from '../../lib/http';

/**
 * Local disk storage. The id is always a server-made UUID, so it is safe as a file name.
 * shortcut: one machine's disk with no backup, replace these functions when an object store is chosen (doc 20, ADR-004).
 */
const uploadDir = () => process.env.UPLOAD_DIR ?? fileURLToPath(new URL('../../../../../uploads', import.meta.url));
const filePath = (id: string) => join(uploadDir(), `${id}.jpg`);

export async function saveFile(id: string, data: Buffer) {
  await mkdir(uploadDir(), { recursive: true });
  await writeFile(filePath(id), data, { flag: 'wx' });
}
/** Callers must check access first. */
export async function sendStoredImage(res: Response, id: string) {
  const data = await readFile(filePath(id)).catch(() => Promise.reject(notFound()));
  res.set({ 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store' }).send(data);
}
export const removeFile = (id: string) => rm(filePath(id), { force: true });

// Checked before decoding, so formats we do not accept (SVG, GIF, TIFF...) never reach their parsers.
function isJpegPngOrWebp(data: Buffer) {
  const hex = data.subarray(0, 4).toString('hex');
  return (
    hex.startsWith('ffd8ff') ||
    hex === '89504e47' ||
    (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP')
  );
}

/** Re-encodes an upload as JPEG. sharp drops all metadata, including GPS location, unless asked to keep it. */
export async function toSafeJpeg(body: unknown) {
  if (!Buffer.isBuffer(body) || !isJpegPngOrWebp(body)) {
    throw new HttpError(415, 'UNSUPPORTED_MEDIA', 'Upload a JPEG, PNG or WebP image.');
  }
  try {
    return await sharp(body, { limitInputPixels: 40_000_000 })
      .rotate() // applies the camera orientation before that tag is dropped
      .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new HttpError(400, 'INVALID_IMAGE', 'This image could not be read. It may be damaged or too large.');
  }
}
