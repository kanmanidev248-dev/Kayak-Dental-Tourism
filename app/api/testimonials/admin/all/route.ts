import { requireAdmin } from '@/lib/server/auth';
import { json, serverError } from '@/lib/server/http';
import { testimonialStore } from '@/lib/server/content/testimonials';

/** Admin: all testimonials including inactive. */
export async function GET(req: Request) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  try {
    return json({ success: true, data: await testimonialStore.list() });
  } catch (err) {
    return serverError('testimonials', err);
  }
}
