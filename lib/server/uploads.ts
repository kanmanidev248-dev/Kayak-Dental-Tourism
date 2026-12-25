import fs from 'node:fs';
import { saveFileToDb } from './media';
import type { UploadedFile } from './multipart';

/**
 * Persist an uploaded file and return the URL to save on the record.
 * Database online → stored (compressed if video) in MariaDB and the temp file is removed.
 * Database offline → kept on disk under /uploads.
 */
export const persistUpload = async (file: UploadedFile, kind = 'image'): Promise<string> => {
  try {
    const stored = await saveFileToDb(file.path, { filename: file.originalname, mimeType: file.mimetype, kind });
    if (stored) {
      fs.unlink(file.path, () => undefined);
      return stored.url;
    }
  } catch (err) {
    console.warn('[uploads] Could not store file in database, keeping it on disk:', (err as Error).message);
  }
  return `/uploads/${file.filename}`;
};
