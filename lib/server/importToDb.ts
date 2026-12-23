import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { prisma } from './db';
import { saveDataUrlToDb, saveFileToDb } from './media';
import { toArray } from './store';

/**
 * Copies the JSON-file data (server/data/*.json) into the database.
 * Each table is only filled when it is EMPTY, so running this twice never duplicates.
 * With `withMedia`, review videos are downloaded/compressed and stored in the DB too.
 */

const DATA_DIR = path.join(process.cwd(), 'data');
const UPLOADS_DIR = path.join(process.cwd(), 'uploads');
const MAX_INT = 2_147_483_647;

const readJson = (file: string): any[] => {
  try {
    const p = path.join(DATA_DIR, file);
    if (!fs.existsSync(p)) return [];
    const parsed = JSON.parse(fs.readFileSync(p, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn(`[import] Could not read ${file}:`, (err as Error).message);
    return [];
  }
};

/** Keep small legacy ids (1, 2, 3…) so existing links keep working; let the DB assign the rest. */
const keepId = (row: any) => (Number.isInteger(row.id) && row.id > 0 && row.id < MAX_INT ? { id: row.id } : {});
const date = (v: unknown) => (v && !isNaN(new Date(String(v)).getTime()) ? new Date(String(v)) : new Date());
const status = (v: unknown) => (v === 'inactive' ? 'inactive' : 'active');

const log = (msg: string) => console.log(`[import] ${msg}`);

/** Download a remote file (e.g. an old Cloudinary video) to a temp path. */
const download = async (url: string): Promise<string | null> => {
  try {
    const res = await fetch(url);
    if (!res.ok) {
      log(`  ✗ download failed (${res.status}): ${url}`);
      return null;
    }
    const tmp = path.join(os.tmpdir(), `kayal-dl-${crypto.randomBytes(6).toString('hex')}${path.extname(new URL(url).pathname) || '.mp4'}`);
    fs.writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
    return tmp;
  } catch (err) {
    log(`  ✗ download error: ${(err as Error).message}`);
    return null;
  }
};

/** Resolve an old video link to a DB media URL (or null if the file no longer exists). */
const migrateVideo = async (url: string, name: string): Promise<string | null> => {
  if (!url) return null;
  if (url.startsWith('/api/media/')) return url;

  let tmp: string | null = null;
  let cleanup = false;
  const local = /\/uploads\/([^/?#]+)$/.exec(url);
  if (local && fs.existsSync(path.join(UPLOADS_DIR, decodeURIComponent(local[1])))) {
    tmp = path.join(UPLOADS_DIR, decodeURIComponent(local[1]));
  } else if (/^https?:\/\//i.test(url) && !local) {
    tmp = await download(url);
    cleanup = true;
  }
  if (!tmp) return null;

  try {
    const stored = await saveFileToDb(tmp, { filename: name || path.basename(tmp), mimeType: 'video/mp4', kind: 'review-video' });
    return stored?.url ?? null;
  } finally {
    if (cleanup) fs.unlink(tmp, () => undefined);
  }
};

/**
 * Bookings made before booking types existed: online consultations were saved with the
 * time "Online Consultation" and clinic-style statuses. Mark them as consultations and move
 * them onto the consultation flow. Safe to re-run (only touches unmigrated rows).
 */
export const migrateBookingTypes = async (): Promise<number> => {
  const legacy = await prisma.appointment.findMany({
    where: { type: 'appointment', appointmentTime: 'Online Consultation' },
    select: { id: true, status: true },
  });
  const map: Record<string, 'new' | 'under_review' | 'plan_sent' | 'closed'> = {
    pending: 'new',
    confirmed: 'under_review',
    rescheduled: 'under_review',
    completed: 'plan_sent',
    cancelled: 'closed',
  };
  for (const row of legacy) {
    await prisma.appointment.update({
      where: { id: row.id },
      data: { type: 'consultation', status: map[row.status] || 'new' },
    });
  }
  return legacy.length;
};

/**
 * Move every feedback video that still points outside the DB (Cloudinary, /uploads)
 * into the media table, compressed. Safe to re-run: already-migrated rows are skipped.
 * Links whose files no longer exist are cleared so the site doesn't show broken players.
 */
export const migrateFeedbackVideos = async () => {
  const rows = await prisma.feedback.findMany({ where: { videoUrl: { not: null } } });
  let moved = 0;
  let missing = 0;
  for (const f of rows) {
    if (!f.videoUrl || f.videoUrl.startsWith('/api/media/')) continue;
    log(`Migrating review video from ${f.name}…`);
    const url = await migrateVideo(f.videoUrl, f.videoName || `review-${f.name}.mp4`);
    if (url) moved++;
    else missing++;
    await prisma.feedback.update({ where: { id: f.id }, data: { videoUrl: url, hasVideo: !!url } });
  }
  return { moved, missing };
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const importDiskDataToDb = async (_opts: { withMedia?: boolean } = {}) => {
  const summary: Record<string, string> = {};

  // Doctors
  if ((await prisma.doctor.count()) === 0) {
    const rows = readJson('doctors.json');
    for (const d of rows) {
      await prisma.doctor.create({
        data: {
          ...keepId(d),
          name: String(d.name || 'Doctor'),
          qualification: String(d.qualification || ''),
          specialization: String(d.specialization || ''),
          experience: parseInt(d.experience, 10) || 0,
          image: String(d.image || ''),
          description: String(d.description || ''),
          availability: JSON.stringify(toArray(d.availability)),
          status: status(d.status),
          createdAt: date(d.createdAt),
        },
      });
    }
    summary.doctors = `${rows.length} imported`;
  } else summary.doctors = 'already had data — skipped';

  // Services
  if ((await prisma.service.count()) === 0) {
    const rows = readJson('services.json');
    const seen = new Set<string>();
    for (const s of rows) {
      const slug = String(s.slug || s.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      await prisma.service.create({
        data: {
          ...keepId(s),
          name: String(s.name),
          slug,
          image: String(s.image || ''),
          shortDescription: String(s.shortDescription || ''),
          description: String(s.description || ''),
          benefits: JSON.stringify(toArray(s.benefits)),
          treatmentProcess: s.treatmentProcess ? String(s.treatmentProcess) : null,
          whoNeeds: s.whoNeeds ? String(s.whoNeeds) : null,
          duration: String(s.duration || ''),
          status: status(s.status),
          createdAt: date(s.createdAt),
        },
      });
    }
    summary.services = `${seen.size} imported`;
  } else summary.services = 'already had data — skipped';

  // Testimonials
  if ((await prisma.testimonial.count()) === 0) {
    const rows = readJson('testimonials.json');
    for (const t of rows) {
      await prisma.testimonial.create({
        data: {
          ...keepId(t),
          patientName: String(t.patientName || 'Patient'),
          review: String(t.review || ''),
          rating: Math.min(Math.max(parseInt(t.rating, 10) || 5, 1), 5),
          image: String(t.image || ''),
          status: status(t.status),
          createdAt: date(t.createdAt),
        },
      });
    }
    summary.testimonials = `${rows.length} imported`;
  } else summary.testimonials = 'already had data — skipped';

  // FAQs
  if ((await prisma.fAQ.count()) === 0) {
    const rows = readJson('faqs.json');
    for (const f of rows) {
      await prisma.fAQ.create({
        data: {
          ...keepId(f),
          question: String(f.question || ''),
          answer: String(f.answer || ''),
          displayOrder: parseInt(f.displayOrder, 10) || 0,
          status: status(f.status),
          createdAt: date(f.createdAt),
        },
      });
    }
    summary.faqs = `${rows.length} imported`;
  } else summary.faqs = 'already had data — skipped';

  // Appointments (embedded photo attachments → media table)
  if ((await prisma.appointment.count()) === 0) {
    const rows = readJson('appointments.json');
    let files = 0;
    for (const a of rows) {
      let attachments: any[] = [];
      try {
        attachments = typeof a.attachments === 'string' ? JSON.parse(a.attachments) : Array.isArray(a.attachments) ? a.attachments : [];
      } catch {
        attachments = [];
      }
      for (const att of attachments) {
        if (typeof att?.url === 'string' && att.url.startsWith('data:')) {
          const media = await saveDataUrlToDb(att.url, att.name || 'attachment', 'attachment');
          if (media) {
            att.url = media.url;
            att.size = media.size;
            files++;
          }
        }
      }
      const st = ['pending', 'confirmed', 'rescheduled', 'completed', 'cancelled'].includes(a.status) ? a.status : 'pending';
      await prisma.appointment.create({
        data: {
          patientName: String(a.patientName || 'Patient'),
          phone: String(a.phone || ''),
          email: String(a.email || ''),
          serviceName: a.serviceName ? String(a.serviceName) : null,
          doctorName: a.doctorName ? String(a.doctorName) : 'Any Available Doctor',
          appointmentDate: date(a.appointmentDate),
          appointmentTime: String(a.appointmentTime || ''),
          message: a.message ? String(a.message) : null,
          status: st,
          adminNote: a.adminNote ? String(a.adminNote) : null,
          attachments: attachments.length ? JSON.stringify(attachments) : null,
          createdAt: date(a.createdAt),
        },
      });
    }
    summary.appointments = `${rows.length} imported (${files} attachments moved into the media table)`;
  } else summary.appointments = 'already had data — skipped';

  // Feedback (video links are kept as-is here; migrateFeedbackVideos() moves them into the DB)
  if ((await prisma.feedback.count()) === 0) {
    const rows = readJson('feedbacks.json');
    for (const f of rows) {
      const videoUrl: string | null = f.videoUrl ? String(f.videoUrl) : null;
      await prisma.feedback.create({
        data: {
          name: String(f.name || 'Patient'),
          phone: String(f.phone || ''),
          email: String(f.email || ''),
          subject: String(f.subject || 'General Inquiry'),
          message: String(f.message || ''),
          rating: Math.min(Math.max(parseInt(f.rating, 10) || 5, 1), 5),
          status: f.status === 'read' ? 'read' : 'unread',
          hasVideo: !!videoUrl,
          videoUrl,
          videoName: f.videoName ? String(f.videoName) : null,
          videoSize: f.videoSize ? String(f.videoSize) : null,
          isPublishedToTestimonials: !!f.isPublishedToTestimonials && !!(videoUrl || f.message),
          createdAt: date(f.createdAt),
        },
      });
    }
    summary.feedback = `${rows.length} imported`;
  } else summary.feedback = 'already had data — skipped';

  return summary;
};

/** Store the website's own testimonial videos (public/assets/*.mp4) compressed in the DB. */
export const importSiteVideos = async (assetsDir: string) => {
  const results: string[] = [];
  if (!fs.existsSync(assetsDir)) return results;
  for (const file of fs.readdirSync(assetsDir).filter((f) => /\.(mp4|webm|mov)$/i.test(f))) {
    const exists = await prisma.media.findFirst({ where: { kind: 'site-video', filename: { startsWith: file.replace(/\.[^.]+$/, '') } } });
    if (exists) {
      results.push(`${file}: already stored (#${exists.id})`);
      continue;
    }
    log(`Compressing & storing site video ${file}…`);
    const stored = await saveFileToDb(path.join(assetsDir, file), { filename: file, mimeType: 'video/mp4', kind: 'site-video' });
    if (stored) {
      const mb = (n: number) => (n / 1048576).toFixed(1);
      results.push(`${file}: ${mb(stored.originalSize)}MB → ${mb(stored.size)}MB  ${stored.url}`);
    }
  }
  return results;
};
