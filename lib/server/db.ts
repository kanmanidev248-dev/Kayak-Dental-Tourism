import net from 'node:net';
import { PrismaClient } from '@prisma/client';

/**
 * Database connection and "is MySQL online?" state.
 *  - Database online  → MariaDB/MySQL is the single source of truth.
 *  - Database offline → JSON files in /data are used instead (see store.ts).
 *
 * State lives on globalThis: Next.js may load this module more than once (one copy per
 * route bundle, and again on every hot reload in development), and all copies must share
 * one Prisma client and one online/offline decision.
 */
type DbState = { prisma?: PrismaClient; online: boolean; ready?: Promise<boolean> };
const g = globalThis as unknown as { __kayalDb?: DbState };
const state: DbState = (g.__kayalDb ??= { online: false });

export const prisma: PrismaClient = (state.prisma ??= new PrismaClient({
  log: process.env.PRISMA_LOG_QUERIES === 'true' ? ['query', 'error', 'warn'] : ['error'],
}));

export const isDbOnline = (): boolean => state.online;

/** Used by the seed script, which connects on its own. */
export const setDbConnected = (online: boolean) => {
  state.online = online;
  state.ready = Promise.resolve(online);
};

/** Quick TCP probe of the DATABASE_URL host, so start-up doesn't hang when the DB is down. */
const probeDatabase = (): Promise<boolean> => {
  let host = '127.0.0.1';
  let port = 3306;
  try {
    const u = new URL(process.env.DATABASE_URL || '');
    host = u.hostname || host;
    port = Number(u.port) || port;
  } catch {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(3000);
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    socket.once('timeout', () => done(false));
    socket.connect(port, host);
  });
};

const connect = async (): Promise<boolean> => {
  if (process.env.DATABASE_URL && (await probeDatabase())) {
    try {
      await prisma.$connect();
      await prisma.$queryRaw`SELECT 1`;
      state.online = true;
      console.log('✅ Database connected — MariaDB/MySQL is the source of truth');
      const { seedInitialData } = await import('./seed');
      await seedInitialData();
      return true;
    } catch (err) {
      console.warn('⚠️  Database reachable but connection failed:', (err as Error).message.split('\n')[0]);
    }
  }
  state.online = false;
  console.log('💾 Database offline — using JSON file storage in /data');
  return false;
};

/**
 * Connects (once) and seeds the database. Every data access awaits this first, so no
 * request can write to the JSON files while the database is still being checked.
 */
export const ensureDb = (): Promise<boolean> => (state.ready ??= connect());

/**
 * True when MySQL is the source of truth. Waits for the first connection attempt, but
 * returns at once when the database is already online (also while it is being seeded,
 * so the seed's own writes don't wait for themselves).
 */
export const dbReady = async (): Promise<boolean> => state.online || ensureDb();
