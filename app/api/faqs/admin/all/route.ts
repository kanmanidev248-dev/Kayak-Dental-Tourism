import { requireAdmin } from '@/lib/server/auth';
import { json, serverError } from '@/lib/server/http';
import { faqStore } from '@/lib/server/content/faqs';

/** Admin: all FAQs including inactive. */
export async function GET(req: Request) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  try {
    return json({ success: true, data: await faqStore.list() });
  } catch (err) {
    return serverError('faqs', err);
  }
}
