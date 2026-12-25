import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebStream } from 'node:stream/web';
import Busboy from 'busboy';

/**
 * Streams a multipart/form-data request to disk (like multer did): files are never held
 * in memory, so large patient videos don't exhaust the server's RAM.
 */

export interface UploadedFile {
  fieldname: string;
  originalname: string;
  mimetype: string;
  /** Name on disk (inside the upload directory). */
  filename: string;
  path: string;
  size: number;
}

export type Fields = Record<string, string | string[]>;

export type UploadErrorCode = 'LIMIT_FILE_SIZE' | 'LIMIT_FILE_COUNT' | 'LIMIT_UNEXPECTED_FILE' | 'FILE_TYPE' | 'BAD_REQUEST';

export class UploadError extends Error {
  constructor(public code: UploadErrorCode, message: string) {
    super(message);
  }
}

export interface MultipartOptions {
  /** Form field that may carry files; files in any other field are rejected. */
  fileField: string;
  maxFiles: number;
  maxFileSize: number;
  dir: string;
  accept: (file: { originalname: string; mimetype: string }) => boolean;
  /** Message of the FILE_TYPE error when `accept` refuses a file. */
  rejectMessage: string;
  /** Name to store the file under. */
  filename: (originalname: string) => string;
}

/** `name[]` and repeated names become arrays, like multer's body parsing. */
const appendField = (fields: Fields, rawName: string, value: string) => {
  const isArray = rawName.endsWith('[]');
  const name = isArray ? rawName.slice(0, -2) : rawName;
  const existing = fields[name];
  if (existing === undefined) fields[name] = isArray ? [value] : value;
  else if (Array.isArray(existing)) existing.push(value);
  else fields[name] = [existing, value];
};

export const parseMultipart = (req: Request, opts: MultipartOptions): Promise<{ fields: Fields; files: UploadedFile[] }> =>
  new Promise((resolve, reject) => {
    if (!req.body) {
      reject(new UploadError('BAD_REQUEST', 'Empty request.'));
      return;
    }
    fs.mkdirSync(opts.dir, { recursive: true });

    const fields: Fields = {};
    const files: UploadedFile[] = [];
    const writes: Promise<void>[] = [];
    let failed: UploadError | Error | null = null;
    let fileCount = 0;

    let bb: Busboy.Busboy;
    try {
      bb = Busboy({
        headers: { 'content-type': req.headers.get('content-type') || '' },
        limits: { fileSize: opts.maxFileSize, files: opts.maxFiles + 1, fields: 200, fieldSize: 1024 * 1024 },
      });
    } catch {
      reject(new UploadError('BAD_REQUEST', 'Invalid form data.'));
      return;
    }

    const fail = (err: UploadError | Error) => {
      if (!failed) failed = err;
    };

    bb.on('field', (name, value) => appendField(fields, name, value));

    bb.on('file', (name, stream, info) => {
      const originalname = info.filename || 'file';
      const mimetype = info.mimeType || 'application/octet-stream';
      if (failed) {
        stream.resume();
        return;
      }
      if (name !== opts.fileField) {
        fail(new UploadError('LIMIT_UNEXPECTED_FILE', 'Unexpected file field.'));
        stream.resume();
        return;
      }
      fileCount += 1;
      if (fileCount > opts.maxFiles) {
        fail(new UploadError('LIMIT_FILE_COUNT', 'Too many files.'));
        stream.resume();
        return;
      }
      if (!opts.accept({ originalname, mimetype })) {
        fail(new UploadError('FILE_TYPE', opts.rejectMessage));
        stream.resume();
        return;
      }

      const filename = opts.filename(originalname);
      const filePath = path.join(opts.dir, filename);
      const file: UploadedFile = { fieldname: name, originalname, mimetype, filename, path: filePath, size: 0 };
      files.push(file);
      const out = fs.createWriteStream(filePath);
      stream.on('data', (chunk: Buffer) => {
        file.size += chunk.length;
      });
      stream.on('limit', () => fail(new UploadError('LIMIT_FILE_SIZE', 'File too large.')));
      writes.push(
        new Promise<void>((res) => {
          out.on('finish', () => res());
          out.on('error', (err) => {
            fail(err);
            res();
          });
        })
      );
      stream.pipe(out);
    });

    bb.on('filesLimit', () => fail(new UploadError('LIMIT_FILE_COUNT', 'Too many files.')));

    const cleanup = () => files.forEach((f) => fs.unlink(f.path, () => undefined));

    bb.on('error', (err) => {
      cleanup();
      reject(new UploadError('BAD_REQUEST', (err as Error)?.message || 'Invalid form data.'));
    });

    bb.on('close', async () => {
      await Promise.all(writes);
      if (failed) {
        cleanup();
        reject(failed);
        return;
      }
      resolve({ fields, files });
    });

    Readable.fromWeb(req.body as unknown as NodeWebStream<Uint8Array>).pipe(bb);
  });
