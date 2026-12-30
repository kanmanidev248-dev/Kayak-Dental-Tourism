import { requireAdmin } from '@/lib/server/auth';
import { json, notFound, readJson, type Ctx } from '@/lib/server/http';
import { sendBookingConfirmation, sendStatusEmail } from '@/lib/server/email';
import { appointmentStore } from '@/lib/server/content/appointments';

/**
 * POST /api/appointments/:id/email  (admin)
 * Send the patient's email again: { kind: "status" } (default) for the current status,
 * or { kind: "confirmation" } for the "we received your booking" email.
 */
export async function POST(req: Request, { params }: Ctx<{ id: string }>) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const parsed = await readJson(req);
  if (parsed.response) return parsed.response;
  try {
    const appt = await appointmentStore.get((await params).id);
    if (!appt) return notFound('Appointment not found');
    if (!appt.email) return json({ success: false, message: 'This booking has no email address.' }, 400);

    const email = parsed.value.kind === 'confirmation' ? await sendBookingConfirmation(appt) : await sendStatusEmail(appt);
    return json(
      { success: email.sent, email, message: email.sent ? `Email sent to ${appt.email}` : email.error },
      email.sent ? 200 : 502
    );
  } catch (err) {
    console.error('resendEmail error:', err);
    return json({ success: false, message: 'Could not send the email. Please try again.' }, 500);
  }
}
