import { requireAdmin } from '@/lib/server/auth';
import { badRequest, json, notFound, readFormWithImage, serverError, type Ctx } from '@/lib/server/http';
import { persistUpload } from '@/lib/server/uploads';
import { testimonialStore, readBody } from '@/lib/server/content/testimonials';

type Params = Ctx<{ id: string }>;

export async function PUT(req: Request, { params }: Params) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const form = await readFormWithImage(req);
  if (form.response) return form.response;
  try {
    const { data, errors } = readBody(form.value.body, true);
    if (errors.length) return badRequest(errors[0], errors);
    if (form.value.file) data.image = await persistUpload(form.value.file);
    const updated = await testimonialStore.update((await params).id, data);
    if (!updated) return notFound('Testimonial not found');
    return json({ success: true, data: updated });
  } catch (err) {
    return serverError('testimonials', err, 'Failed to update testimonial');
  }
}

export async function DELETE(req: Request, { params }: Params) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  try {
    const ok = await testimonialStore.remove((await params).id);
    if (!ok) return notFound('Testimonial not found');
    return json({ success: true, message: 'Testimonial deleted' });
  } catch (err) {
    return serverError('testimonials', err);
  }
}
