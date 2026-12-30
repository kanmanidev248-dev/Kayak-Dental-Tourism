import { requireAdmin } from '@/lib/server/auth';
import { badRequest, json, readJson } from '@/lib/server/http';
import { cleanStr, DATE_RE, isSafeAttachmentUrl, isValidEmail, isValidPhone, publicWriteLimiter, todayInIST } from '@/lib/server/security';
import { after } from 'next/server';
import { notifyNewBooking } from '@/lib/server/email';
import { saveDataUrlToDb } from '@/lib/server/media';
import { doctorStore } from '@/lib/server/content/doctors';
import {
  ANY_DOCTOR,
  appointmentStore,
  CONSULTATION_TIME,
  computeBookedTimes,
  dayKey,
  INITIAL_STATUS,
  isClockSlot,
  slotKey,
  weekdayOf,
  type BookingType,
} from '@/lib/server/content/appointments';

/** Bookings may carry compressed photo/PDF attachments as data URLs. */
const MAX_BOOKING_BYTES = 35 * 1024 * 1024;

/** Admin: bookings, filtered by ?type=&status=&date=&doctorName=&serviceName=, paged with ?page=&limit=. */
export async function GET(req: Request) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  try {
    const q = new URL(req.url).searchParams;
    const status = q.get('status');
    const date = q.get('date');
    const doctorName = q.get('doctorName');
    const serviceName = q.get('serviceName');
    const take = Math.min(Math.max(Number(q.get('limit')) || 100, 1), 500);
    const page = Math.max(Number(q.get('page')) || 1, 1);

    let list = await appointmentStore.list();
    const type = q.get('type');
    if (type === 'appointment' || type === 'consultation') list = list.filter((a) => a.type === type);
    if (status && status !== 'all') list = list.filter((a) => a.status === status);
    if (doctorName) {
      const needle = doctorName.toLowerCase();
      list = list.filter((a) => (a.doctorName || '').toLowerCase().includes(needle));
    }
    if (serviceName) {
      const needle = serviceName.toLowerCase();
      list = list.filter((a) => (a.serviceName || '').toLowerCase().includes(needle));
    }
    if (date) list = list.filter((a) => dayKey(a.appointmentDate) === date.slice(0, 10));

    return json({ success: true, data: list.slice((page - 1) * take, page * take), total: list.length, page, limit: take });
  } catch (err) {
    console.error('getAppointments error:', err);
    return json({ success: false, message: 'Failed to load appointments' }, 500);
  }
}

/** Public: book a clinic appointment or request an online consultation. */
export async function POST(req: Request) {
  const limited = publicWriteLimiter(req);
  if (limited) return limited;
  const parsed = await readJson(req, MAX_BOOKING_BYTES);
  if (parsed.response) return parsed.response;
  try {
    // `status` and `adminNote` are intentionally NOT read from the public request.
    const body = parsed.value;
    const patientName = cleanStr(body.patientName, 100);
    const phone = cleanStr(body.phone, 30);
    const email = cleanStr(body.email, 254).toLowerCase();
    const serviceName = cleanStr(body.serviceName, 120) || 'General Dental Consultation';
    const requestedDoctor = cleanStr(body.doctorName, 120);
    const type: BookingType =
      body.type === 'consultation' || cleanStr(body.appointmentTime, 40) === CONSULTATION_TIME ? 'consultation' : 'appointment';
    // Consultations have no clinic slot; appointments need a concrete time.
    const appointmentTime = type === 'consultation' ? CONSULTATION_TIME : cleanStr(body.appointmentTime, 40) || '10:00 AM';
    const message = cleanStr(body.message, 2000);

    const errors: string[] = [];
    if (patientName.length < 2 || !/^[\p{L}\p{M}][\p{L}\p{M}\s.'-]*$/u.test(patientName)) {
      errors.push('Please enter a valid full name (letters only).');
    }
    if (!isValidPhone(phone)) errors.push('Please enter a valid phone number.');
    if (!isValidEmail(email)) errors.push('Please enter a valid email address.');

    const rawDate = cleanStr(body.appointmentDate, 40);
    // A consultation is a request received today; only clinic visits carry a chosen date.
    const dateStr = type === 'consultation' || !rawDate ? todayInIST() : rawDate.split('T')[0];
    const today = todayInIST();
    if (!DATE_RE.test(dateStr) || isNaN(new Date(`${dateStr}T00:00:00.000Z`).getTime())) {
      errors.push('Please choose a valid appointment date.');
    } else {
      const d = new Date(`${dateStr}T00:00:00.000Z`);
      const minDate = new Date(`${today}T00:00:00.000Z`);
      minDate.setUTCDate(minDate.getUTCDate() - 1); // tolerate visitor timezone differences
      const maxDate = new Date(`${today}T00:00:00.000Z`);
      maxDate.setUTCFullYear(maxDate.getUTCFullYear() + 1);
      if (d < minDate) errors.push('Appointment date cannot be in the past.');
      if (d > maxDate) errors.push('Appointments can be booked up to one year in advance.');
    }

    // Doctor: must be an active doctor, or "Any Available Doctor".
    let doctorName = ANY_DOCTOR;
    let doctorId: number | null = null;
    if (type === 'appointment' && requestedDoctor && requestedDoctor.toLowerCase() !== ANY_DOCTOR.toLowerCase()) {
      const doctors = await doctorStore.list({ status: 'active' });
      const doc = doctors.find((d: any) => d.name.toLowerCase() === requestedDoctor.toLowerCase());
      if (!doc) {
        errors.push('The selected doctor is not available. Please choose another doctor.');
      } else {
        doctorName = doc.name;
        doctorId = Number(doc.id) || null;
        const days: string[] = doc.availability || [];
        if (DATE_RE.test(dateStr) && isClockSlot(appointmentTime) && days.length && !days.includes(weekdayOf(dateStr))) {
          errors.push(`${doc.name} is available on ${days.join(', ')}. Please choose another date.`);
        }
      }
    }

    // Attachments: at most 5 safe URLs / data URLs.
    let attachmentList: Array<{ name: string; url: string; size?: number; type?: string }> = [];
    if (body.attachments) {
      let list: unknown = body.attachments;
      if (typeof list === 'string') {
        try {
          list = JSON.parse(list);
        } catch {
          list = null;
        }
      }
      if (!Array.isArray(list) || list.length > 5) {
        errors.push('Invalid attachments (maximum 5 files).');
      } else {
        attachmentList = list
          .filter((a: any) => a && isSafeAttachmentUrl(a.url))
          .map((a: any) => ({
            name: cleanStr(a.name, 150) || 'attachment',
            url: String(a.url),
            size: Number(a.size) || undefined,
            type: cleanStr(a.type, 80) || undefined,
          }));
        if (attachmentList.length !== list.length) errors.push('Only images, PDF reports and videos can be attached.');
      }
    }

    if (errors.length) return badRequest(errors[0], errors);

    // Per-doctor double-booking protection.
    if (isClockSlot(appointmentTime)) {
      const { booked } = await computeBookedTimes(dateStr, doctorName);
      if (booked.includes(slotKey(appointmentTime))) {
        return json(
          {
            success: false,
            message:
              doctorName === ANY_DOCTOR
                ? 'This time slot is fully booked. Please choose another time.'
                : `${doctorName} is already booked at ${appointmentTime}. Please choose another time.`,
          },
          409
        );
      }
    }

    // Move embedded files (data URLs) into the database media store.
    for (const att of attachmentList) {
      if (att.url.startsWith('data:')) {
        try {
          const media = await saveDataUrlToDb(att.url, att.name, 'attachment');
          if (media) {
            att.url = media.url;
            att.size = media.size;
          }
        } catch (err) {
          console.warn('[appointments] Could not move attachment to DB, keeping inline:', (err as Error).message);
        }
      }
    }

    const created = await appointmentStore.create({
      patientName,
      phone,
      email,
      serviceName,
      doctorId,
      doctorName,
      appointmentDate: `${dateStr}T00:00:00.000Z`,
      appointmentTime,
      message,
      type,
      status: INITIAL_STATUS[type],
      adminNote: '',
      attachments: attachmentList.length ? JSON.stringify(attachmentList) : null,
    });
    console.log(
      type === 'consultation'
        ? `[Consultation] Request #${created.id} from ${patientName}`
        : `[Appointment] Booking #${created.id} for ${patientName} on ${dateStr} ${appointmentTime}`
    );

    // Confirmation to the patient + "new booking" notice to the clinic, sent after the response so
    // the patient isn't kept waiting. Results (and any failure) show in the admin panel's email log.
    after(() => notifyNewBooking(created).catch((err) => console.error('[Email] Booking emails crashed:', err)));

    return json(
      { success: true, data: created, message: type === 'consultation' ? 'Consultation request received' : 'Appointment booked successfully' },
      201
    );
  } catch (error) {
    console.error('createAppointment error:', error);
    return json({ success: false, message: 'Failed to book appointment. Please try again.' }, 500);
  }
}
