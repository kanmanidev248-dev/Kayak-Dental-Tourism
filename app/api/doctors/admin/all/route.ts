import { requireAdmin } from '@/lib/server/auth';
import { json, serverError } from '@/lib/server/http';
import { doctorStore } from '@/lib/server/content/doctors';

/** Admin: all doctors including inactive. */
export async function GET(req: Request) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  try {
    return json({ success: true, data: await doctorStore.list() });
  } catch (err) {
    return serverError('doctors', err);
  }
}
