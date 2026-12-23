import { requireAdmin } from '@/lib/server/auth';
import { badRequest, json, readFormWithImage, serverError } from '@/lib/server/http';
import { persistUpload } from '@/lib/server/uploads';
import { testimonialStore, readBody } from '@/lib/server/content/testimonials';

/** Public: active testimonials only. */
export async function GET() {
  try {
    return json({ success: true, data: await testimonialStore.list({ status: 'active' }) });
  } catch (err) {
    return serverError('testimonials', err);
  }
}

/** Admin: add a testimonial (multipart form, optional "image" file). */
export async function POST(req: Request) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const form = await readFormWithImage(req);
  if (form.response) return form.response;
  try {
    const { data, errors } = readBody(form.value.body, false);
    if (errors.length) return badRequest(errors[0], errors);
    if (form.value.file) data.image = await persistUpload(form.value.file);
    data.image = data.image || '';
    return json({ success: true, data: await testimonialStore.create(data) }, 201);
  } catch (err) {
    return serverError('testimonials', err, 'Failed to create testimonial');
  }
}
