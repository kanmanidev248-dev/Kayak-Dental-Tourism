import { ensureDb } from '@/lib/server/db';

export async function GET() {
  const database = (await ensureDb()) ? 'mysql' : 'json-files';
  return Response.json({ status: 'OK', message: 'KAYAL Dental API is running 🦷', database });
}
