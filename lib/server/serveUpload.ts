import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as WebStream } from 'node:stream/web';
import { UPLOADS_DIR } from './http';

const TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp',
  '.heic': 'image/heic', '.heif': 'image/heif', '.pdf': 'application/pdf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.m4v': 'video/x-m4v', '.ogv': 'video/ogg',
  '.3gp': 'video/3gpp', '.mkv': 'video/x-matroska', '.avi': 'video/x-msvideo', '.flv': 'video/x-flv',
  '.wmv': 'video/x-ms-wmv', '.ts': 'video/mp2t',
};
const MEDIA_EXT = /\.(jpe?g|png|gif|webp|heic|heif|mp4|webm|mov|m4v|ogv|3gp|mkv|avi|flv|wmv|ts|pdf)$/i;

/**
 * Serves a file saved under /uploads (used while the database is offline).
 * nosniff + a locked-down CSP stop uploaded files from executing as pages;
 * anything that is not an image/video/PDF is forced to download.
 */
export const serveUpload = async (req: Request, segments: string[]): Promise<Response> => {
  const notFound = () => Response.json({ success: false, message: 'Sorry, we could not find what you were looking for.' }, { status: 404 });
  if (!segments.length || segments.some((s) => !s || s.startsWith('.') || s.includes('\\'))) return notFound();

  const filePath = path.resolve(UPLOADS_DIR, ...segments);
  if (!filePath.startsWith(UPLOADS_DIR + path.sep)) return notFound();
  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(filePath);
  } catch {
    return notFound();
  }
  if (!stat.isFile()) return notFound();

  const headers = new Headers({
    'Content-Type': TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
    'Content-Length': String(stat.size),
    'Cache-Control': 'public, max-age=0',
    'Last-Modified': stat.mtime.toUTCString(),
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; sandbox",
  });
  if (!MEDIA_EXT.test(filePath)) headers.set('Content-Disposition', 'attachment');
  if (req.method === 'HEAD') return new Response(null, { headers });
  const body = Readable.toWeb(fs.createReadStream(filePath)) as WebStream<Uint8Array>;
  return new Response(body as unknown as BodyInit, { headers });
};
