import fs from 'node:fs';
import path from 'node:path';
import { json, safeUploadName, UPLOADS_DIR } from '@/lib/server/http';
import { parseMultipart, UploadError, type UploadedFile } from '@/lib/server/multipart';
import { publicWriteLimiter } from '@/lib/server/security';
import { saveFileToDb } from '@/lib/server/media';
import { isCloudinaryConfigured, uploadToCloudinary } from '@/lib/server/cloudinary';

// Patient uploads: photos, X-rays/PDF reports and review videos only.
const ALLOWED_UPLOAD_EXT = /^\.(jpe?g|png|gif|webp|heic|heif|pdf|mp4|webm|mov|m4v|mkv|avi|3gp|ogv|flv|wmv|ts)$/i;
const ALLOWED_UPLOAD_MIME = /^(image\/(jpeg|png|gif|webp|heic|heif)|application\/pdf|video\/[a-z0-9.+-]+)$/i;

const acceptPatientFile = ({ originalname, mimetype }: { originalname: string; mimetype: string }) => {
  const ext = path.extname(originalname);
  const genericVideo =
    /^\.(mp4|webm|mov|m4v|mkv|avi|3gp|ogv|flv|wmv|ts)$/i.test(ext) && (!mimetype || mimetype === 'application/octet-stream');
  return ALLOWED_UPLOAD_EXT.test(ext) && (ALLOWED_UPLOAD_MIME.test(mimetype) || genericVideo);
};

/**
 * POST /api/appointments/upload — up to 5 files (100MB each) in the "files" field.
 * Storage order: MariaDB (videos compressed) → Cloudinary → local disk.
 */
export async function POST(req: Request) {
  const limited = publicWriteLimiter(req);
  if (limited) return limited;

  let files: UploadedFile[];
  try {
    ({ files } = await parseMultipart(req, {
      fileField: 'files',
      maxFiles: 5,
      maxFileSize: 100 * 1024 * 1024,
      dir: UPLOADS_DIR,
      accept: acceptPatientFile,
      rejectMessage: 'Only images, PDF reports and video files can be uploaded.',
      filename: safeUploadName,
    }));
  } catch (err) {
    const code = err instanceof UploadError ? err.code : '';
    const message =
      code === 'LIMIT_FILE_SIZE'
        ? 'File is too large (maximum 100MB).'
        : code === 'LIMIT_FILE_COUNT' || code === 'LIMIT_UNEXPECTED_FILE'
          ? 'You can upload up to 5 files at a time.'
          : (err as Error)?.message || 'File upload failed.';
    return json({ success: false, files: [], message }, 400);
  }

  if (!files.length) return json({ success: false, message: 'Please choose a file to upload.' }, 400);

  try {
    const host = req.headers.get('host') || 'localhost';
    const protocol = req.headers.get('x-forwarded-proto') === 'https' || new URL(req.url).protocol === 'https:' ? 'https' : 'http';

    const uploaded = await Promise.all(
      files.map(async (f) => {
        let url = `${protocol}://${host}/uploads/${f.filename}`;
        let size = f.size;
        let stored = false;

        try {
          const media = await saveFileToDb(f.path, { filename: f.originalname, mimeType: f.mimetype, kind: 'patient-upload' });
          if (media) {
            url = media.url;
            size = media.size;
            stored = true;
            fs.unlink(f.path, () => undefined);
          }
        } catch (err) {
          console.warn(`[upload] DB storage failed for ${f.originalname}:`, (err as Error).message);
        }

        if (!stored && isCloudinaryConfigured()) {
          try {
            const result = await Promise.race([
              uploadToCloudinary(f.path, 'kayal_dental/patient_media'),
              new Promise<null>((_, reject) => setTimeout(() => reject(new Error('Cloudinary timeout')), 60_000)),
            ]);
            if (result?.url) {
              url = result.url;
              fs.unlink(f.path, () => undefined);
            }
          } catch (err) {
            console.warn(`[upload] Cloudinary failed for ${f.originalname}:`, (err as Error).message);
          }
        }

        return { name: f.originalname, url, size, type: f.mimetype };
      })
    );

    return json({ success: true, files: uploaded });
  } catch (error) {
    console.error('uploadAppointmentFiles error:', error);
    return json({ success: false, message: 'The file could not be uploaded. Please try again.' }, 500);
  }
}
