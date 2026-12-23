import { requireAdmin } from '@/lib/server/auth';
import { json } from '@/lib/server/http';
import { appointmentStore, STATUS_FLOWS, type AppointmentItem } from '@/lib/server/content/appointments';

/** Admin: counts per status for clinic appointments and online consultations. */
export async function GET(req: Request) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  try {
    const list = await appointmentStore.list();
    const appts = list.filter((a) => a.type === 'appointment');
    const consults = list.filter((a) => a.type === 'consultation');
    const countIn = (rows: AppointmentItem[], statuses: string[]) =>
      Object.fromEntries(statuses.map((s) => [s, rows.filter((a) => a.status === s).length]));
    return json({
      success: true,
      data: {
        // Clinic appointment counts (top level kept for older dashboards)
        total: appts.length,
        ...countIn(appts, Object.keys(STATUS_FLOWS.appointment)),
        appointments: { total: appts.length, ...countIn(appts, Object.keys(STATUS_FLOWS.appointment)) },
        consultations: { total: consults.length, ...countIn(consults, Object.keys(STATUS_FLOWS.consultation)) },
      },
    });
  } catch (err) {
    console.error('getAppointmentStats error:', err);
    return json({ success: false, message: 'Failed to load statistics' }, 500);
  }
}
