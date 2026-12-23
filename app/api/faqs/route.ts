import { requireAdmin } from '@/lib/server/auth';
import { badRequest, json, readJson, serverError } from '@/lib/server/http';
import { faqStore, readBody } from '@/lib/server/content/faqs';

/** Public: active FAQs in display order. */
export async function GET() {
  try {
    return json({ success: true, data: await faqStore.list({ status: 'active' }) });
  } catch (err) {
    return serverError('faqs', err);
  }
}

export async function POST(req: Request) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const body = await readJson(req);
  if (body.response) return body.response;
  try {
    const { data, errors } = readBody(body.value, false);
    if (errors.length) return badRequest(errors[0], errors);
    return json({ success: true, data: await faqStore.create(data) }, 201);
  } catch (err) {
    return serverError('faqs', err, 'Failed to create FAQ');
  }
}
