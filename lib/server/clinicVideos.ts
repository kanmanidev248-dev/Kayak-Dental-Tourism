import crypto from 'node:crypto';
import { prisma } from './db';
import { CLINIC_VIDEOS } from '../clinicVideos';

/**
 * Adds the clinic's four patient videos to Patient Feedback (shown on the website) ONE time.
 * After that the admin manages them like any other review: hiding or deleting one is final,
 * because a marker row remembers that this already ran. The marker lives in the media table
 * (no schema change needed); it holds no file and is never shown anywhere.
 */
const MARKER = 'clinic-videos-added-v1';

/** True once the videos were added; from then on Patient Feedback is never refilled on startup. */
export const clinicVideosAlreadyAdded = async (): Promise<boolean> =>
  !!(await prisma.media.findFirst({ where: { kind: 'system-marker', filename: MARKER }, select: { id: true } }));

export const addClinicVideosOnce = async (): Promise<number> => {
  if (await clinicVideosAlreadyAdded()) return 0;

  const urls = CLINIC_VIDEOS.map((v) => v.videoUrl);
  const existing = new Set(
    (await prisma.feedback.findMany({ where: { videoUrl: { in: urls } }, select: { videoUrl: true } })).map((r) => r.videoUrl)
  );
  // Place them before the oldest message, so newer patient reviews are listed first.
  const oldest = await prisma.feedback.findFirst({ orderBy: { createdAt: 'asc' }, select: { createdAt: true } });
  const base = Math.min(oldest?.createdAt.getTime() ?? Date.now(), Date.now());

  let added = 0;
  for (const [i, v] of CLINIC_VIDEOS.entries()) {
    if (existing.has(v.videoUrl)) continue;
    await prisma.feedback.create({
      data: {
        name: v.name,
        phone: '',
        email: '',
        subject: v.subject,
        message: v.message,
        rating: 5,
        status: 'read',
        hasVideo: true,
        videoUrl: v.videoUrl,
        videoName: v.videoName,
        isPublishedToTestimonials: true,
        createdAt: new Date(base - (i + 1) * 60_000),
      },
    });
    added++;
  }

  await prisma.media.create({
    data: {
      token: crypto.randomBytes(16).toString('hex'),
      filename: MARKER,
      mimeType: 'text/plain',
      size: 0,
      originalSize: 0,
      chunkSize: 0,
      kind: 'system-marker',
    },
  });
  return added;
};
