import { requireAdmin } from '@/lib/server/auth';
import { badRequest, json, notFound, readFormWithImage, serverError, type Ctx } from '@/lib/server/http';
import { persistUpload } from '@/lib/server/uploads';
import { doctorStore, readDoctorBody } from '@/lib/server/content/doctors';

type Params = Ctx<{ id: string }>;

/** Public: one active doctor. */
export async function GET(_req: Request, { params }: Params) {
  try {
    const doc = await doctorStore.get((await params).id);
    if (!doc || doc.status !== 'active') return notFound('Doctor not found');
    return json({ success: true, data: doc });
  } catch (err) {
    return serverError('doctors', err);
  }
}

export async function PUT(req: Request, { params }: Params) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const form = await readFormWithImage(req);
  if (form.response) return form.response;
  try {
    const { data, errors } = readDoctorBody(form.value.body, true);
    if (errors.length) return badRequest(errors[0], errors);
    if (form.value.file) data.image = await persistUpload(form.value.file);
    const updated = await doctorStore.update((await params).id, data);
    if (!updated) return notFound('Doctor not found');
    return json({ success: true, data: updated });
  } catch (err) {
    return serverError('doctors', err, 'Failed to update doctor');
  }
}

export async function DELETE(req: Request, { params }: Params) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  try {
    const ok = await doctorStore.remove((await params).id);
    if (!ok) return notFound('Doctor not found');
    return json({ success: true, message: 'Doctor deleted' });
  } catch (err) {
    return serverError('doctors', err);
  }
}
