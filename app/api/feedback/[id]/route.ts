import { requireAdmin } from '@/lib/server/auth';
import { json, notFound, readJson, serverError, type Ctx } from '@/lib/server/http';
import { feedbackStore } from '@/lib/server/content/feedback';

type Params = Ctx<{ id: string }>;

export async function PUT(req: Request, { params }: Params) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const body = await readJson(req);
  if (body.response) return body.response;
  try {
    // Whitelist: admins may only change read status and publication state.
    const updates: Record<string, unknown> = {};
    if (body.value.status === 'read' || body.value.status === 'unread') updates.status = body.value.status;
    if (typeof body.value.isPublishedToTestimonials === 'boolean') {
      updates.isPublishedToTestimonials = body.value.isPublishedToTestimonials;
    }
    const updated = await feedbackStore.update((await params).id, updates);
    if (!updated) return notFound('Feedback not found');
    return json({ success: true, message: 'Feedback updated successfully', data: updated });
  } catch (err) {
    return serverError('feedback', err);
  }
}

export async function DELETE(req: Request, { params }: Params) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  try {
    const ok = await feedbackStore.remove((await params).id);
    if (!ok) return notFound('Feedback not found');
    return json({ success: true, message: 'Feedback deleted successfully' });
  } catch (err) {
    return serverError('feedback', err);
  }
}
