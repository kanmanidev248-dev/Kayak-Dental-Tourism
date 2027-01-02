import { json } from '@/lib/server/http';
import { cleanStr, DATE_RE } from '@/lib/server/security';
import { ANY_DOCTOR, computeBookedTimes } from '@/lib/server/content/appointments';

/**
 * GET /api/appointments/booked-slots?date=YYYY-MM-DD&doctorName=...
 * Returns the slots that can't be booked for that doctor on that date.
 */
export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams;
    const date = (q.get('date') || '').slice(0, 10);
    if (!DATE_RE.test(date)) return json({ success: false, message: 'Please choose a date.' }, 400);
    const doctorName = cleanStr(q.get('doctorName') || '', 120);
    const { booked } = await computeBookedTimes(date, doctorName || ANY_DOCTOR);
    return json({ success: true, bookedTimes: booked });
  } catch (error) {
    console.error('getBookedSlots error:', error);
    return json({ success: false, message: 'Could not load the available times. Please try again.' }, 500);
  }
}
