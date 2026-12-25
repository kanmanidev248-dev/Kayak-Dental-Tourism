import { requireAdmin } from '@/lib/server/auth';
import { badRequest, json, readFormWithImage, serverError } from '@/lib/server/http';
import { persistUpload } from '@/lib/server/uploads';
import { readServiceBody, serviceStore, slugTaken } from '@/lib/server/content/services';

/** Public: active services only. */
export async function GET() {
  try {
    return json({ success: true, data: await serviceStore.list({ status: 'active' }) });
  } catch (err) {
    return serverError('services', err);
  }
}

/** Admin: add a service (multipart form, optional "image" file). */
export async function POST(req: Request) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const form = await readFormWithImage(req);
  if (form.response) return form.response;
  try {
    const { data, errors } = readServiceBody(form.value.body, false);
    if (!errors.length && (await slugTaken(data.slug))) errors.push('A service with this name/slug already exists.');
    if (errors.length) return badRequest(errors[0], errors);
    if (form.value.file) data.image = await persistUpload(form.value.file);
    data.image = data.image || '';
    return json({ success: true, data: await serviceStore.create(data) }, 201);
  } catch (err) {
    return serverError('services', err, 'Failed to create service');
  }
}
