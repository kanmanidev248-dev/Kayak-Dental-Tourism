/**
 * Runs once when the Next.js server starts: connect to MySQL (or fall back to the JSON
 * files in data/) and seed the admin user and starter content, before the first visitor
 * arrives. Requests also wait for this, so nothing is lost if one comes in early.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return; // not while building
  const { ensureDb } = await import('./lib/server/db');
  await ensureDb();
}
