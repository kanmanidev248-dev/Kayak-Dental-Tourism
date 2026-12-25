import { requireAdmin } from '@/lib/server/auth';
import { badRequest, json, notFound, readFormWithImage, serverError, type Ctx } from '@/lib/server/http';
import { persistUpload } from '@/lib/server/uploads';
import { readServiceBody, serviceStore, slugTaken } from '@/lib/server/content/services';

type Params = Ctx<{ id: string }>;

export async function PUT(req: Request, { params }: Params) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const form = await readFormWithImage(req);
  if (form.response) return form.response;
  try {
    const { id } = await params;
    const { data, errors } = readServiceBody(form.value.body, true);
    if (!errors.length && data.slug && (await slugTaken(data.slug, id))) {
      errors.push('A service with this name/slug already exists.');
    }
    if (errors.length) return badRequest(errors[0], errors);
    if (form.value.file) data.image = await persistUpload(form.value.file);
    const updated = await serviceStore.update(id, data);
    if (!updated) return notFound('Service not found');
    return json({ success: true, data: updated });
  } catch (err) {
    return serverError('services', err, 'Failed to update service');
  }
}

export async function DELETE(req: Request, { params }: Params) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  try {
    const ok = await serviceStore.remove((await params).id);
    if (!ok) return notFound('Service not found');
    return json({ success: true, message: 'Service deleted' });
  } catch (err) {
    return serverError('services', err);
  }
}
