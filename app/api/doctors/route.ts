import { requireAdmin } from '@/lib/server/auth';
import { badRequest, json, readFormWithImage, serverError } from '@/lib/server/http';
import { persistUpload } from '@/lib/server/uploads';
import { doctorStore, readDoctorBody } from '@/lib/server/content/doctors';

/** Public: active doctors only. */
export async function GET() {
  try {
    return json({ success: true, data: await doctorStore.list({ status: 'active' }) });
  } catch (err) {
    return serverError('doctors', err);
  }
}

/** Admin: add a doctor (multipart form, optional "image" file). */
export async function POST(req: Request) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const form = await readFormWithImage(req);
  if (form.response) return form.response;
  try {
    const { data, errors } = readDoctorBody(form.value.body, false);
    if (errors.length) return badRequest(errors[0], errors);
    if (form.value.file) data.image = await persistUpload(form.value.file);
    data.image = data.image || '';
    return json({ success: true, data: await doctorStore.create(data) }, 201);
  } catch (err) {
    return serverError('doctors', err, 'Failed to create doctor');
  }
}
