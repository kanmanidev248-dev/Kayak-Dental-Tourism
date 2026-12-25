import { requireAdmin } from '@/lib/server/auth';
import { json, notFound, readJson, type Ctx } from '@/lib/server/http';
import { cleanStr, DATE_RE, todayInIST } from '@/lib/server/security';
import { sendStatusNotificationEmail } from '@/lib/server/email';
import { ANY_DOCTOR, appointmentStore, computeBookedTimes, isClockSlot, slotKey, STATUS_FLOWS } from '@/lib/server/content/appointments';

/**
 * POST /api/appointments/:id/book-visit  (admin)
 * Turns an online consultation (status "plan_sent") into a confirmed clinic appointment,
 * links the two records, and moves the consultation to "booked_visit".
 */
export async function POST(req: Request, { params }: Ctx<{ id: string }>) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const parsed = await readJson(req);
  if (parsed.response) return parsed.response;
  try {
    const consultation = await appointmentStore.get((await params).id);
    if (!consultation || consultation.type !== 'consultation') return notFound('Online consultation not found');
    if (!(STATUS_FLOWS.consultation[consultation.status] || []).includes('booked_visit')) {
      return json({ success: false, message: 'Send the treatment plan first, then book the clinic visit.' }, 400);
    }

    const body = parsed.value;
    const dateStr = cleanStr(body.appointmentDate, 40).slice(0, 10);
    const appointmentTime = cleanStr(body.appointmentTime, 40);
    const serviceName = cleanStr(body.serviceName, 120) || consultation.serviceName || 'Dental Treatment';
    const adminNote = cleanStr(body.adminNote, 2000);

    if (!DATE_RE.test(dateStr) || dateStr < todayInIST()) {
      return json({ success: false, message: 'Please choose a visit date from today onwards.' }, 400);
    }
    if (!isClockSlot(appointmentTime)) return json({ success: false, message: 'Please choose a visit time.' }, 400);
    const { booked } = await computeBookedTimes(dateStr, ANY_DOCTOR);
    if (booked.includes(slotKey(appointmentTime))) {
      return json({ success: false, message: `${appointmentTime} on ${dateStr} is fully booked. Please choose another time.` }, 409);
    }

    const visit = await appointmentStore.create({
      type: 'appointment',
      patientName: consultation.patientName,
      phone: consultation.phone,
      email: consultation.email,
      serviceName,
      doctorName: ANY_DOCTOR,
      appointmentDate: `${dateStr}T00:00:00.000Z`,
      appointmentTime,
      message: consultation.message
        ? `From online consultation #${consultation.id}: ${consultation.message}`
        : `From online consultation #${consultation.id}`,
      status: 'confirmed',
      adminNote,
      attachments: consultation.attachments ?? null,
    });
    const updated = await appointmentStore.update(consultation.id, { status: 'booked_visit', linkedAppointmentId: visit.id });

    if (consultation.email) {
      sendStatusNotificationEmail({
        patientName: consultation.patientName,
        email: consultation.email,
        phone: consultation.phone,
        serviceName,
        appointmentDate: new Date(visit.appointmentDate),
        appointmentTime,
        status: 'confirmed',
        previousStatus: consultation.status,
        adminNote: adminNote || undefined,
      }).catch((err) => console.error('Error sending visit confirmation email:', err));
    }

    return json({ success: true, data: { consultation: updated, appointment: visit }, message: 'Clinic visit booked and confirmed.' }, 201);
  } catch (error) {
    console.error('bookVisitFromConsultation error:', error);
    return json({ success: false, message: 'Failed to book the clinic visit' }, 500);
  }
}
