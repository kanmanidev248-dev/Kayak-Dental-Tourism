import { json, notFound, serverError, type Ctx } from '@/lib/server/http';
import { serviceStore } from '@/lib/server/content/services';

/** Public: one active service by its URL slug. */
export async function GET(_req: Request, { params }: Ctx<{ slug: string }>) {
  try {
    const [service] = await serviceStore.list({ slug: String((await params).slug), status: 'active' });
    if (!service) return notFound('Service not found');
    return json({ success: true, data: service });
  } catch (err) {
    return serverError('services', err);
  }
}
