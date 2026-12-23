import fs from 'node:fs';
import path from 'node:path';
import { prisma, isDbOnline, dbReady } from './db';

/**
 * One storage API for every entity.
 *  - Database online  → MariaDB/MySQL is the single source of truth.
 *  - Database offline → JSON files in /data are used instead.
 * Never both at once, so ids and edits can't drift apart.
 */

export type Row = Record<string, any>;
type ModelName = 'doctor' | 'service' | 'testimonial' | 'fAQ' | 'feedback' | 'appointment';

export interface StoreOptions<T> {
  model: ModelName;
  file: string;
  /** Written only when the JSON file does not exist yet (never re-seeded after deletes). */
  seed: Row[];
  /** Pick/serialise the fields the database column set accepts. */
  toDb: (data: Row) => Row;
  /** Normalise a DB or disk row into the API shape (adds `_id`, parses JSON columns, ISO dates). */
  format: (row: Row) => T;
  orderBy?: Row | Row[];
  /** Sort for disk mode, equivalent of orderBy. */
  sort?: (a: Row, b: Row) => number;
}

export const DATA_DIR = path.join(process.cwd(), 'data');

const iso = (v: unknown): unknown => (v instanceof Date ? v.toISOString() : v);

export const normaliseDates = (row: Row): Row => {
  const out: Row = { ...row };
  for (const k of Object.keys(out)) out[k] = iso(out[k]);
  return out;
};

/** Legacy disk rows may only have `_id: "fb_1789…"`; derive a stable numeric id. */
const ensureNumericId = (row: Row, fallback: number): Row => {
  if (typeof row.id === 'number' && Number.isFinite(row.id)) return row;
  const digits = String(row._id ?? '').replace(/\D/g, '');
  return { ...row, id: digits ? Number(digits.slice(0, 15)) : fallback };
};

const matches = (row: Row, where?: Row) =>
  !where || Object.entries(where).every(([k, v]) => row[k] === v);

export function createStore<T extends Row>(opts: StoreOptions<T>) {
  const filePath = path.join(DATA_DIR, opts.file);
  const delegate = () => (prisma as any)[opts.model];

  const readDisk = (): Row[] => {
    try {
      if (!fs.existsSync(filePath)) {
        writeDisk(opts.seed);
        return [...opts.seed];
      }
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      return Array.isArray(parsed) ? parsed.map((r, i) => ensureNumericId(r, i + 1)) : [];
    } catch (err) {
      console.error(`[store] Failed to read ${opts.file}:`, err);
      return [];
    }
  };

  const writeDisk = (list: Row[]) => {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    // Write to a temp file then rename, so a crash can't leave half-written JSON.
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(list, null, 2), 'utf-8');
    fs.renameSync(tmp, filePath);
  };

  const sameId = (row: Row, id: string | number) =>
    String(row.id) === String(id) || (row._id !== undefined && String(row._id) === String(id));

  return {
    async list(where?: Row): Promise<T[]> {
      await dbReady();
      if (isDbOnline()) {
        const rows = await delegate().findMany({ where, orderBy: opts.orderBy });
        return rows.map((r: Row) => opts.format(normaliseDates(r)));
      }
      const rows = readDisk().filter((r) => matches(r, where));
      if (opts.sort) rows.sort(opts.sort);
      return rows.map((r) => opts.format(r));
    },

    async get(id: string | number): Promise<T | null> {
      await dbReady();
      if (isDbOnline()) {
        const num = Number(id);
        if (!Number.isInteger(num)) return null;
        const row = await delegate().findUnique({ where: { id: num } });
        return row ? opts.format(normaliseDates(row)) : null;
      }
      const row = readDisk().find((r) => sameId(r, id));
      return row ? opts.format(row) : null;
    },

    async create(data: Row): Promise<T> {
      await dbReady();
      if (isDbOnline()) {
        const row = await delegate().create({ data: opts.toDb(data) });
        return opts.format(normaliseDates(row));
      }
      const list = readDisk();
      const nextId = list.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1;
      const now = new Date().toISOString();
      const row = { ...opts.toDb(data), id: nextId, createdAt: now, updatedAt: now };
      writeDisk([row, ...list]);
      return opts.format(row);
    },

    async update(id: string | number, data: Row): Promise<T | null> {
      await dbReady();
      if (isDbOnline()) {
        const num = Number(id);
        if (!Number.isInteger(num)) return null;
        try {
          const row = await delegate().update({ where: { id: num }, data: opts.toDb(data) });
          return opts.format(normaliseDates(row));
        } catch (err: any) {
          if (err?.code === 'P2025') return null; // record not found
          throw err;
        }
      }
      const list = readDisk();
      const idx = list.findIndex((r) => sameId(r, id));
      if (idx === -1) return null;
      list[idx] = { ...list[idx], ...opts.toDb(data), updatedAt: new Date().toISOString() };
      writeDisk(list);
      return opts.format(list[idx]);
    },

    async remove(id: string | number): Promise<boolean> {
      await dbReady();
      if (isDbOnline()) {
        const num = Number(id);
        if (!Number.isInteger(num)) return false;
        try {
          await delegate().delete({ where: { id: num } });
          return true;
        } catch (err: any) {
          if (err?.code === 'P2025') return false;
          throw err;
        }
      }
      const list = readDisk();
      const next = list.filter((r) => !sameId(r, id));
      if (next.length === list.length) return false;
      writeDisk(next);
      return true;
    },

    /** Raw disk rows (used by the DB import script). */
    readDisk,
  };
}

/** Remove undefined keys so partial updates don't overwrite columns with null. */
export const compact = (obj: Row): Row =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));

/** Parse a JSON-array column that may arrive as array, JSON string or plain string. */
export const toArray = (v: unknown): string[] => {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === 'string' && v.trim()) {
    try {
      const p = JSON.parse(v);
      return Array.isArray(p) ? p.map(String) : [v];
    } catch {
      return v.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  return [];
};
