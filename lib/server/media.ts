import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { prisma, dbReady } from './db';

/** 512KB per row: comfortably below MariaDB's default 1MB max_allowed_packet. */
const CHUNK_SIZE = 512 * 1024;

/* ── FFmpeg discovery ──────────────────────────────────────── */
let ffmpegPath: string | null | undefined;

/** FFMPEG_PATH env var → `ffmpeg-static` package (if installed) → `ffmpeg` on PATH. */
export const findFfmpeg = async (): Promise<string | null> => {
  if (ffmpegPath !== undefined) return ffmpegPath;
  const candidates: string[] = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
  try {
    // Optional dependency — only used when installed. Resolved at run time from the app folder,
    // so the bundler doesn't require the package to exist at build time.
    const stat = createRequire(path.join(process.cwd(), 'package.json'))('ffmpeg-static');
    if (stat) candidates.push(stat);
  } catch {
    /* not installed */
  }
  candidates.push('ffmpeg');

  for (const c of candidates) {
    const ok = await new Promise<boolean>((resolve) =>
      execFile(/*turbopackIgnore: true*/ c, ['-version'], { timeout: 10_000 }, (err) => resolve(!err))
    );
    if (ok) {
      ffmpegPath = c;
      console.log(`🎬 FFmpeg found (${c}) — videos will be compressed before storage`);
      return c;
    }
  }
  ffmpegPath = null;
  console.warn('⚠️  FFmpeg not found — videos are stored without compression. Install ffmpeg or set FFMPEG_PATH.');
  return null;
};

export const isVideo = (mime: string, name = '') =>
  /^video\//i.test(mime) || /\.(mp4|webm|mov|m4v|mkv|avi|3gp|ogv|flv|wmv|ts)$/i.test(name);

/**
 * Compress a video to web-friendly H.264/AAC MP4:
 *  - max 1280px on the long side (720p class), even dimensions
 *  - CRF 28 (good visual quality at a fraction of the size), 30fps cap
 *  - AAC 96kbps audio, `faststart` so playback begins before the download ends
 * Returns the compressed file path, or null if compression isn't possible / didn't help.
 */
export const compressVideo = async (inputPath: string): Promise<string | null> => {
  const ffmpeg = await findFfmpeg();
  if (!ffmpeg) return null;
  const out = path.join(os.tmpdir(), `kayal-${crypto.randomBytes(6).toString('hex')}.mp4`);
  const args = [
    '-y', '-i', inputPath,
    '-vf', "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=30",
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '96k', '-ac', '2',
    '-movflags', '+faststart',
    out,
  ];
  const ok = await new Promise<boolean>((resolve) =>
    execFile(/*turbopackIgnore: true*/ ffmpeg, args, { timeout: 15 * 60_000, maxBuffer: 16 * 1024 * 1024 }, (err) => {
      if (err) console.warn('[media] Video compression failed:', err.message.split('\n')[0]);
      resolve(!err);
    })
  );
  if (!ok || !fs.existsSync(out)) return null;
  // Keep the original if "compression" made it bigger (already well-compressed source).
  if (fs.statSync(out).size >= fs.statSync(inputPath).size) {
    fs.unlinkSync(out);
    return null;
  }
  return out;
};

export interface StoredMedia {
  id: number;
  url: string;
  size: number;
  originalSize: number;
  mimeType: string;
}

export const mediaUrl = (id: number, token: string) => `/api/media/${id}/${token}`;

/** Store a buffer in the database as chunks. Requires the DB to be online. */
export const saveBufferToDb = async (
  buf: Buffer,
  opts: { filename: string; mimeType: string; originalSize?: number; kind?: string }
): Promise<StoredMedia> => {
  const media = await prisma.media.create({
    data: {
      token: crypto.randomBytes(24).toString('hex'),
      filename: opts.filename.slice(0, 190),
      mimeType: opts.mimeType,
      size: buf.length,
      originalSize: opts.originalSize ?? buf.length,
      chunkSize: CHUNK_SIZE,
      kind: opts.kind || 'upload',
    },
  });
  try {
    for (let i = 0, idx = 0; i < buf.length; i += CHUNK_SIZE, idx++) {
      await prisma.mediaChunk.create({
        data: { mediaId: media.id, index: idx, data: new Uint8Array(buf.subarray(i, i + CHUNK_SIZE)) },
      });
    }
  } catch (err) {
    await prisma.media.delete({ where: { id: media.id } }).catch(() => undefined);
    throw err;
  }
  return { id: media.id, url: mediaUrl(media.id, media.token), size: buf.length, originalSize: opts.originalSize ?? buf.length, mimeType: opts.mimeType };
};

/**
 * Persist an uploaded file: compress videos, then store in the database when it is
 * online. Returns null when the DB is offline (caller keeps its disk/cloud fallback).
 */
export const saveFileToDb = async (
  filePath: string,
  opts: { filename: string; mimeType: string; kind?: string }
): Promise<StoredMedia | null> => {
  if (!(await dbReady())) return null;
  const originalSize = fs.statSync(filePath).size;
  let source = filePath;
  let mimeType = opts.mimeType || 'application/octet-stream';
  let filename = opts.filename;

  if (isVideo(mimeType, filename)) {
    const compressed = await compressVideo(filePath);
    if (compressed) {
      source = compressed;
      mimeType = 'video/mp4';
      filename = filename.replace(/\.[^.]+$/, '') + '.mp4';
    }
  }

  try {
    const buf = fs.readFileSync(/*turbopackIgnore: true*/ source);
    const stored = await saveBufferToDb(buf, { filename, mimeType, originalSize, kind: opts.kind });
    const pct = Math.round((1 - stored.size / originalSize) * 100);
    console.log(`[media] Stored ${filename} in DB as #${stored.id} (${(stored.size / 1048576).toFixed(1)}MB${pct > 0 ? `, ${pct}% smaller` : ''})`);
    return stored;
  } finally {
    if (source !== filePath) fs.unlink(source, () => undefined);
  }
};

/** Decode a `data:<mime>;base64,...` URL and store it. */
export const saveDataUrlToDb = async (dataUrl: string, filename: string, kind = 'attachment'): Promise<StoredMedia | null> => {
  if (!(await dbReady())) return null;
  const m = /^data:([^;,]+);base64,(.*)$/s.exec(dataUrl);
  if (!m) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (isVideo(m[1], filename)) {
    const tmp = path.join(os.tmpdir(), `kayal-${crypto.randomBytes(6).toString('hex')}${path.extname(filename) || '.mp4'}`);
    fs.writeFileSync(tmp, buf);
    try {
      return await saveFileToDb(tmp, { filename, mimeType: m[1], kind });
    } finally {
      fs.unlink(tmp, () => undefined);
    }
  }
  return saveBufferToDb(buf, { filename, mimeType: m[1], kind });
};

/**
 * GET /api/media/:id/:token — streams a stored file from the database, with HTTP Range
 * support so videos can be seeked. Each file is reachable only with its random token,
 * so patient attachments can't be discovered by guessing sequential ids.
 */
export const streamMedia = async (req: Request, rawId: string, rawToken: string): Promise<Response> => {
  const notFound = () => Response.json({ success: false, message: 'File not found' }, { status: 404 });
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0 || !(await dbReady())) return notFound();

  const media = await prisma.media.findUnique({ where: { id } });
  const token = String(rawToken || '');
  const valid =
    !!media &&
    token.length === media.token.length &&
    crypto.timingSafeEqual(Buffer.from(token), Buffer.from(media.token));
  if (!media || !valid) return notFound();

  const total = media.size;
  let start = 0;
  let end = total - 1;
  let status = 200;
  const headers = new Headers();
  const range = req.headers.get('range');
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!m) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
    if (m[1] === '' && m[2] !== '') {
      start = Math.max(total - Number(m[2]), 0); // suffix range: last N bytes
    } else {
      start = Number(m[1]);
      if (m[2] !== '') end = Math.min(Number(m[2]), total - 1);
    }
    if (start > end || start >= total) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
    }
    status = 206;
    headers.set('Content-Range', `bytes ${start}-${end}/${total}`);
  }

  headers.set('Content-Type', media.mimeType);
  headers.set('Content-Length', String(end - start + 1));
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
  if (!/^(image|video)\/|^application\/pdf$/i.test(media.mimeType)) {
    headers.set('Content-Disposition', 'attachment');
  }
  if (req.method === 'HEAD') return new Response(null, { status, headers });

  // Pull one database chunk at a time, only as fast as the visitor downloads.
  const first = Math.floor(start / media.chunkSize);
  const last = Math.floor(end / media.chunkSize);
  let idx = first;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (idx > last) {
        controller.close();
        return;
      }
      try {
        const chunk = await prisma.mediaChunk.findUnique({ where: { mediaId_index: { mediaId: id, index: idx } } });
        if (!chunk) {
          controller.close();
          return;
        }
        const chunkStart = idx * media.chunkSize;
        const from = Math.max(start - chunkStart, 0);
        const to = Math.min(end - chunkStart + 1, chunk.data.length);
        controller.enqueue(new Uint8Array(Buffer.from(chunk.data).subarray(from, to)));
        idx += 1;
      } catch (err) {
        controller.error(err);
      }
    },
  });
  return new Response(body, { status, headers });
};
