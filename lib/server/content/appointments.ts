import { isDbOnline } from '../db';
import { createStore, compact } from '../store';
import { doctorStore } from './doctors';

/* ── Booking types & their status flows ────────────────────────
 * appointment  (clinic visit):        pending → confirmed → completed, with rescheduled / cancelled
 * consultation (online consultation): new → under_review → plan_sent → booked_visit, or closed
 */
export type BookingType = 'appointment' | 'consultation';

export const STATUS_FLOWS: Record<BookingType, Record<string, string[]>> = {
  appointment: {
    pending: ['rescheduled', 'confirmed', 'cancelled'],
    rescheduled: ['confirmed', 'cancelled'],
    confirmed: ['completed', 'cancelled'],
    completed: [],
    cancelled: ['pending'],
  },
  consultation: {
    new: ['under_review', 'closed'],
    under_review: ['plan_sent', 'closed'],
    plan_sent: ['booked_visit', 'closed'],
    booked_visit: [],
    closed: ['new'],
  },
};

/** Friendly names shown to people (same wording as the admin panel). */
const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending Review',
  rescheduled: 'Rescheduled',
  confirmed: 'Confirmed',
  completed: 'Completed Care',
  cancelled: 'Cancelled',
  new: 'New Request',
  under_review: 'Under Review',
  plan_sent: 'Plan Sent',
  booked_visit: 'Visit Booked',
  closed: 'Closed',
};
export const statusLabel = (s: string) => STATUS_LABELS[s] || s;

/** @deprecated kept for older imports — clinic appointment flow */
export const ALLOWED_STATUS_TRANSITIONS = STATUS_FLOWS.appointment;

export const VALID_STATUSES = [
  'pending', 'confirmed', 'rescheduled', 'completed', 'cancelled',
  'new', 'under_review', 'plan_sent', 'booked_visit', 'closed',
] as const;
export type Status = (typeof VALID_STATUSES)[number];

export const INITIAL_STATUS: Record<BookingType, Status> = { appointment: 'pending', consultation: 'new' };
export const CONSULTATION_TIME = 'Online Consultation';

/** Older rows have no type: online consultations were saved with the time "Online Consultation". */
export const bookingTypeOf = (a: { type?: string | null; appointmentTime?: string | null }): BookingType =>
  a.type === 'consultation' || (!a.type && a.appointmentTime === CONSULTATION_TIME) ? 'consultation' : 'appointment';

/** Map a legacy clinic-style status onto the consultation flow. */
export const legacyConsultationStatus = (s: string): Status =>
  (({ pending: 'new', confirmed: 'under_review', rescheduled: 'under_review', completed: 'plan_sent', cancelled: 'closed' } as Record<string, Status>)[s] ||
    (VALID_STATUSES.includes(s as Status) ? (s as Status) : 'new'));

export const ANY_DOCTOR = 'Any Available Doctor';
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export interface AppointmentItem {
  id: number;
  _id: string;
  type: BookingType;
  linkedAppointmentId?: number | null;
  patientName: string;
  phone: string;
  email: string;
  serviceName?: string | null;
  doctorId?: number | null;
  doctorName?: string | null;
  appointmentDate: string;
  appointmentTime: string;
  message?: string | null;
  status: Status;
  adminNote?: string | null;
  attachments?: string | null;
  createdAt: string;
  updatedAt: string;
}

const formatAppointment = (a: any): AppointmentItem => {
  const type = bookingTypeOf(a);
  let status: Status = VALID_STATUSES.includes(a.status) ? a.status : INITIAL_STATUS[type];
  // A consultation must always carry a consultation-flow status (legacy rows used clinic statuses).
  if (type === 'consultation' && !(status in STATUS_FLOWS.consultation)) status = legacyConsultationStatus(status);
  return {
    ...a,
    _id: String(a.id),
    type,
    appointmentDate: a.appointmentDate ? new Date(a.appointmentDate).toISOString() : '',
    status,
  };
};

export const appointmentStore = createStore<AppointmentItem>({
  model: 'appointment',
  file: 'appointments.json',
  seed: [],
  orderBy: { createdAt: 'desc' },
  sort: (a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
  format: formatAppointment,
  toDb: (a) =>
    compact({
      type: a.type,
      linkedAppointmentId: a.linkedAppointmentId,
      patientName: a.patientName,
      phone: a.phone,
      email: a.email,
      serviceName: a.serviceName,
      // Doctor relation ids only exist in the database; keep the readable name everywhere.
      doctorId: isDbOnline() ? a.doctorId : undefined,
      doctorName: a.doctorName,
      appointmentDate: a.appointmentDate !== undefined ? new Date(a.appointmentDate) : undefined,
      appointmentTime: a.appointmentTime,
      message: a.message,
      status: a.status,
      adminNote: a.adminNote,
      attachments: a.attachments,
    }),
});

/* ── Slot logic ────────────────────────────────────────────── */
export const slotKey = (t: string) => t.replace(/\s+/g, ' ').trim().toUpperCase();
/** Bookings without a concrete clock time (e.g. online consultation requests) never conflict. */
export const isClockSlot = (t: string) => /^\d{1,2}:\d{2}\s?(AM|PM)?$/i.test(t.trim());
export const dayKey = (iso: string) => (iso || '').slice(0, 10);
export const weekdayOf = (dateStr: string) => WEEKDAYS[new Date(`${dateStr}T00:00:00.000Z`).getUTCDay()];

/**
 * Which clock slots are full for `doctorName` on `dateStr`?
 *  - A specific doctor: taken if that doctor already has the slot, or if every
 *    active doctor is busy then (bookings for "any doctor" also need someone).
 *  - "Any available doctor": taken only when all active doctors are busy.
 */
export const computeBookedTimes = async (dateStr: string, doctorName: string) => {
  const [all, doctors] = await Promise.all([appointmentStore.list(), doctorStore.list({ status: 'active' })]);
  const capacity = Math.max(doctors.length, 1);
  const sameDay = all.filter(
    (a) => a.status !== 'cancelled' && dayKey(a.appointmentDate) === dateStr && isClockSlot(a.appointmentTime || '')
  );

  const perSlot = new Map<string, { total: number; doctors: Set<string> }>();
  for (const a of sameDay) {
    const key = slotKey(a.appointmentTime);
    const entry = perSlot.get(key) || { total: 0, doctors: new Set<string>() };
    entry.total += 1;
    if (a.doctorName && a.doctorName !== ANY_DOCTOR) entry.doctors.add(a.doctorName.toLowerCase());
    perSlot.set(key, entry);
  }

  const specific = doctorName && doctorName !== ANY_DOCTOR ? doctorName.toLowerCase() : '';
  const booked: string[] = [];
  for (const [key, entry] of perSlot) {
    const full = entry.total >= capacity;
    if (full || (specific && entry.doctors.has(specific))) booked.push(key);
  }
  return { booked, doctors };
};
