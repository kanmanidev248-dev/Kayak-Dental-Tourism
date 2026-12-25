import { json } from '@/lib/server/http';
import { cleanStr, DATE_RE } from '@/lib/server/security';
import { ANY_DOCTOR, computeBookedTimes, WEEKDAYS, weekdayOf } from '@/lib/server/content/appointments';

/**
 * GET /api/appointments/booked-slots?date=YYYY-MM-DD&doctorName=...
 * Returns slots that can't be booked for that doctor, plus the doctor's working days.
 */
export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams;
    const date = (q.get('date') || '').slice(0, 10);
    if (!DATE_RE.test(date)) return json({ success: false, message: 'Please choose a date.' }, 400);
    const doctorName = cleanStr(q.get('doctorName') || '', 120);
    const { booked, doctors } = await computeBookedTimes(date, doctorName || ANY_DOCTOR);

    const doc = doctors.find((d: any) => d.name.toLowerCase() === doctorName.toLowerCase());
    const availableDays: string[] = doc?.availability?.length ? doc.availability : WEEKDAYS.slice(1);
    const worksThatDay = !doc || availableDays.includes(weekdayOf(date));

    return json({ success: true, bookedTimes: booked, availableDays, worksThatDay });
  } catch (error) {
    console.error('getBookedSlots error:', error);
    return json({ success: false, message: 'Could not load the available times. Please try again.' }, 500);
  }
}
