import { requireAdmin } from '@/lib/server/auth';
import { json, serverError } from '@/lib/server/http';
import { serviceStore } from '@/lib/server/content/services';

/** Admin: all services including inactive. */
export async function GET(req: Request) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  try {
    return json({ success: true, data: await serviceStore.list() });
  } catch (err) {
    return serverError('services', err);
  }
}
