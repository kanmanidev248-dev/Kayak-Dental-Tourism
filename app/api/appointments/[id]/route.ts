import { requireAdmin } from '@/lib/server/auth';
import { json, notFound, readJson, type Ctx } from '@/lib/server/http';
import { cleanStr } from '@/lib/server/security';
import { sendStatusNotificationEmail } from '@/lib/server/email';
import { appointmentStore, statusLabel, STATUS_FLOWS, VALID_STATUSES } from '@/lib/server/content/appointments';

type Params = Ctx<{ id: string }>;

/** Admin: change status (following the booking's status flow), date/time, note or attachments. */
export async function PUT(req: Request, { params }: Params) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const parsed = await readJson(req, 35 * 1024 * 1024);
  if (parsed.response) return parsed.response;
  try {
    const existing = await appointmentStore.get((await params).id);
    if (!existing) return notFound('Appointment not found');

    const body = parsed.value;
    const update: Record<string, any> = {};

    if (body.status !== undefined && body.status !== existing.status) {
      if (!VALID_STATUSES.includes(body.status)) return json({ success: false, message: 'Please choose a valid status.' }, 400);
      const flow = STATUS_FLOWS[existing.type];
      if (!(body.status in flow)) {
        return json(
          {
            success: false,
            message: `"${statusLabel(body.status)}" is not available for ${existing.type === 'consultation' ? 'an online consultation' : 'a clinic appointment'}.`,
          },
          400
        );
      }
      if (body.status === 'booked_visit') {
        return json({ success: false, message: 'Use "Book Visit" to schedule the clinic appointment for this consultation.' }, 400);
      }
      const allowed = flow[existing.status] || [];
      if (!allowed.includes(body.status)) {
        return json(
          {
            success: false,
            message: `This booking can't move from "${statusLabel(existing.status)}" straight to "${statusLabel(body.status)}". Next step: ${allowed.map(statusLabel).join(' or ') || 'none'}`,
          },
          400
        );
      }
      update.status = body.status;
    }
    if (body.appointmentDate !== undefined) {
      const d = new Date(body.appointmentDate);
      if (isNaN(d.getTime())) return json({ success: false, message: 'Please choose a valid date.' }, 400);
      update.appointmentDate = `${d.toISOString().slice(0, 10)}T00:00:00.000Z`;
    }
    if (body.appointmentTime !== undefined) update.appointmentTime = cleanStr(body.appointmentTime, 40);
    if (body.adminNote !== undefined) update.adminNote = cleanStr(body.adminNote, 2000);
    if (body.attachments !== undefined) {
      update.attachments = typeof body.attachments === 'string' ? body.attachments : JSON.stringify(body.attachments);
    }

    const updated = await appointmentStore.update(existing.id, update);
    if (!updated) return notFound('Appointment not found');

    const changedStatus = update.status && update.status !== existing.status;
    if ((changedStatus || update.appointmentDate || update.appointmentTime) && existing.email) {
      sendStatusNotificationEmail({
        patientName: existing.patientName,
        email: existing.email,
        phone: existing.phone,
        serviceName: existing.serviceName || undefined,
        doctorName: existing.doctorName || undefined,
        appointmentDate: new Date(updated.appointmentDate),
        appointmentTime: updated.appointmentTime,
        status: updated.status,
        previousStatus: existing.status,
        adminNote: updated.adminNote || undefined,
      }).catch((err) => console.error('Error sending status notification email:', err));
    }

    return json({ success: true, data: updated, message: `Appointment updated: ${statusLabel(updated.status)}.` });
  } catch (error) {
    console.error('updateAppointment error:', error);
    return json({ success: false, message: 'Failed to update appointment' }, 500);
  }
}

export async function DELETE(req: Request, { params }: Params) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  try {
    const ok = await appointmentStore.remove((await params).id);
    if (!ok) return notFound('Appointment not found');
    return json({ success: true, message: 'Appointment deleted successfully' });
  } catch (error) {
    console.error('deleteAppointment error:', error);
    return json({ success: false, message: 'Something went wrong. Please try again.' }, 500);
  }
}
