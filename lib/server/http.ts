import crypto from 'node:crypto';
import path from 'node:path';
import { parseMultipart, UploadError, type Fields, type MultipartOptions, type UploadedFile } from './multipart';

/** Small helpers shared by the route handlers in app/api. */

export const json = (data: unknown, status = 200, headers?: HeadersInit) => Response.json(data, { status, headers });

export const notFound = (message: string) => json({ success: false, message }, 404);

export const badRequest = (message: string, errors?: string[]) =>
  json(errors ? { success: false, message, errors } : { success: false, message }, 400);

/** Log the real error, answer with a generic message (never leak internals). */
export const serverError = (tag: string, err: unknown, message = 'Something went wrong. Please try again.') => {
  console.error(`[${tag}]`, err);
  return json({ success: false, message }, 500);
};

/** Route params are a Promise in Next.js 15+. */
export type Ctx<P extends Record<string, string>> = { params: Promise<P> };

/** Where files are stored when the database is offline. */
export const UPLOADS_DIR = path.join(process.cwd(), 'uploads');

const TOO_LARGE = () => json({ success: false, message: 'Request is too large. Please attach smaller files.' }, 413);
const UNREADABLE = () => badRequest('Something went wrong with your request. Please try again.');

type Body = Record<string, any>;
/** Either the parsed value, or the error response to send back. */
type Parsed<T> = { value: T; response?: undefined } | { value?: undefined; response: Response };

/** Read a JSON (or urlencoded) body of at most `maxBytes`. An empty body reads as {}. */
export const readJson = async (req: Request, maxBytes = 1024 * 1024): Promise<Parsed<Body>> => {
  const declared = Number(req.headers.get('content-length') || 0);
  if (declared > maxBytes) return { response: TOO_LARGE() };
  let text: string;
  try {
    text = await req.text();
  } catch {
    return { response: UNREADABLE() };
  }
  if (Buffer.byteLength(text) > maxBytes) return { response: TOO_LARGE() };
  if (!text.trim()) return { value: {} };

  const type = req.headers.get('content-type') || '';
  if (type.includes('application/x-www-form-urlencoded')) {
    return { value: Object.fromEntries(new URLSearchParams(text)) };
  }
  try {
    const value = JSON.parse(text);
    return { value: value && typeof value === 'object' ? value : {} };
  } catch {
    return { response: UNREADABLE() };
  }
};

/* ── Admin image uploads (doctors, services) ── */
const IMAGE_RE = /jpeg|jpg|png|gif|webp/;
const IMAGE_UPLOAD: MultipartOptions = {
  fileField: 'image',
  maxFiles: 1,
  maxFileSize: 5 * 1024 * 1024,
  dir: UPLOADS_DIR,
  accept: ({ originalname, mimetype }) =>
    IMAGE_RE.test(path.extname(originalname).toLowerCase()) && IMAGE_RE.test(mimetype),
  rejectMessage: 'Only image files are allowed',
  filename: (originalname) => `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(originalname)}`,
};

const imageUploadError = (err: unknown) =>
  badRequest(
    err instanceof UploadError && err.code === 'LIMIT_FILE_SIZE'
      ? 'This file is too large. Please choose a smaller file.'
      : err instanceof UploadError && err.code === 'FILE_TYPE'
        ? 'Please choose an image file (JPG, PNG or WebP).'
        : 'This file could not be uploaded. Please try a different file.'
  );

/**
 * Body of an admin form that may carry one image in the "image" field:
 * multipart/form-data (with or without the file) or JSON.
 */
export const readFormWithImage = async (req: Request): Promise<Parsed<{ body: Body; file?: UploadedFile }>> => {
  if ((req.headers.get('content-type') || '').includes('multipart/form-data')) {
    try {
      const { fields, files } = await parseMultipart(req, IMAGE_UPLOAD);
      return { value: { body: fields as Fields, file: files[0] } };
    } catch (err) {
      return { response: imageUploadError(err) };
    }
  }
  const parsed = await readJson(req);
  return parsed.response ? { response: parsed.response } : { value: { body: parsed.value } };
};

/** Unique, filesystem-safe name for a patient upload. */
export const safeUploadName = (originalname: string) => {
  const ext = path.extname(originalname).toLowerCase();
  const base = path
    .basename(originalname, path.extname(originalname))
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 60);
  return `${base}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
};
