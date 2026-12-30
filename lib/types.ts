export interface Doctor {
  _id: string;
  name: string;
  qualification: string;
  specialization: string;
  experience: number;
  image: string;
  description: string;
  availability: string[];
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface Service {
  _id: string;
  name: string;
  slug: string;
  image: string;
  shortDescription: string;
  description: string;
  benefits: string[];
  treatmentProcess: string;
  whoNeeds: string;
  duration: string;
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface Appointment {
  _id: string;
  patientName: string;
  phone: string;
  email: string;
  serviceId?: string;
  serviceName?: string;
  doctorId?: string;
  doctorName?: string;
  appointmentDate: string;
  appointmentTime: string;
  message?: string;
  status: BookingStatus;
  /** "appointment" = clinic visit, "consultation" = online consultation request */
  type?: BookingType;
  /** For consultations: id of the clinic appointment booked from it */
  linkedAppointmentId?: number | null;
  adminNote?: string;
  attachments?: string;
  createdAt: string;
  updatedAt: string;
}

export type BookingType = 'appointment' | 'consultation';
export type BookingStatus =
  | 'pending' | 'confirmed' | 'rescheduled' | 'completed' | 'cancelled'
  | 'new' | 'under_review' | 'plan_sent' | 'booked_visit' | 'closed';

/** Older records have no type: online consultations were saved with time "Online Consultation". */
export const bookingTypeOf = (a: { type?: string; appointmentTime?: string }): BookingType =>
  a.type === 'consultation' || (!a.type && a.appointmentTime === 'Online Consultation') ? 'consultation' : 'appointment';

/** Each booking type has its own status flow (the server enforces the same rules). */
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

/** Status names never overlap between the two flows, so one lookup works for both. */
export const ALLOWED_STATUS_TRANSITIONS: Record<string, string[]> = {
  ...STATUS_FLOWS.appointment,
  ...STATUS_FLOWS.consultation,
};

/** Steps shown in the progress bar for each type (excludes side exits like cancelled/closed). */
export const STATUS_PIPELINE: Record<BookingType, string[]> = {
  appointment: ['pending', 'rescheduled', 'confirmed', 'completed'],
  consultation: ['new', 'under_review', 'plan_sent', 'booked_visit'],
};

export const STATUS_LABELS: Record<string, string> = {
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

/** Short verb for the button / dropdown that moves a booking INTO this status. */
export const STATUS_ACTION_LABELS: Record<string, string> = {
  pending: 'Re-open',
  rescheduled: 'Reschedule',
  confirmed: 'Confirm',
  completed: 'Complete Care',
  cancelled: 'Cancel',
  new: 'Re-open',
  under_review: 'Start Review',
  plan_sent: 'Send Plan',
  booked_visit: 'Book Visit',
  closed: 'Close',
};

/** CSS badge class per status (reuses the existing status colours). */
export const STATUS_STYLE: Record<string, string> = {
  pending: 'status-pending',
  confirmed: 'status-confirmed',
  completed: 'status-completed',
  cancelled: 'status-cancelled',
  rescheduled: 'status-rescheduled',
  new: 'status-pending',
  under_review: 'status-rescheduled',
  plan_sent: 'status-confirmed',
  booked_visit: 'status-completed',
  closed: 'status-cancelled',
};

export interface Testimonial {
  _id: string;
  patientName: string;
  review: string;
  rating: number;
  image?: string;
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface FAQ {
  _id: string;
  question: string;
  answer: string;
  status: 'active' | 'inactive';
  displayOrder: number;
  createdAt: string;
}

/** What happened to one email the server tried to send (see lib/server/email.ts). */
export interface EmailResult {
  sent: boolean;
  /** Nothing was attempted because email isn't set up on the server. */
  skipped?: boolean;
  kind: string;
  to: string;
  /** Plain-language reason when `sent` is false. */
  error?: string;
  code?: string;
  at: string;
}

export interface EmailLogEntry extends EmailResult {
  id: number;
  subject: string;
  ref?: string;
}

/** GET /api/email */
export interface EmailHealth {
  configured: boolean;
  missing: string[];
  host: string;
  port: number;
  secure: boolean;
  from: string;
  clinicTo: string[];
  ok: boolean;
  error?: string;
  checkedAt: string;
  recent: EmailLogEntry[];
}

export interface AppointmentStats {
  total: number;
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  total?: number;
  page?: number;
  limit?: number;
}
