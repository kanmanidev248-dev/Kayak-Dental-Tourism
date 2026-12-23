import { requireAdmin } from '@/lib/server/auth';
import { badRequest, json, notFound, readJson, serverError, type Ctx } from '@/lib/server/http';
import { faqStore, readBody } from '@/lib/server/content/faqs';

type Params = Ctx<{ id: string }>;

export async function PUT(req: Request, { params }: Params) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const body = await readJson(req);
  if (body.response) return body.response;
  try {
    const { data, errors } = readBody(body.value, true);
    if (errors.length) return badRequest(errors[0], errors);
    const updated = await faqStore.update((await params).id, data);
    if (!updated) return notFound('FAQ not found');
    return json({ success: true, data: updated });
  } catch (err) {
    return serverError('faqs', err, 'Failed to update FAQ');
  }
}

export async function DELETE(req: Request, { params }: Params) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  try {
    const ok = await faqStore.remove((await params).id);
    if (!ok) return notFound('FAQ not found');
    return json({ success: true, message: 'FAQ deleted' });
  } catch (err) {
    return serverError('faqs', err);
  }
}
