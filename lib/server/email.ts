import nodemailer, { type Transporter } from 'nodemailer';
import { escapeHtml, isValidEmail } from './security';

/*
 * All emails are sent from the server over SMTP. Every setting comes from environment
 * variables (.env locally, hPanel → Node.js → Environment variables on Hostinger):
 *
 *   SMTP_HOST       mail server, default smtp.gmail.com
 *   SMTP_PORT       587 (STARTTLS, default) or 465 (SSL)
 *   SMTP_SECURE     optional "true" to force SSL; port 465 turns it on automatically
 *   SMTP_USER       the mailbox that sends the emails
 *   SMTP_PASS       its password (for Gmail: a 16-letter App Password)
 *   CLINIC_EMAIL    who receives the "new booking" / "new message" notices
 *                   (comma-separated for several; defaults to SMTP_USER)
 *   MAIL_FROM_NAME  optional sender name, default "Kayal Dental Tourism"
 *
 * Every send returns an EmailResult instead of throwing, so callers can tell the admin
 * exactly what happened. Recent results are kept in memory for the admin panel.
 */

export type EmailKind =
  | 'booking-confirmation'
  | 'clinic-booking'
  | 'status-update'
  | 'message-receipt'
  | 'clinic-message'
  | 'test';

export interface EmailResult {
  sent: boolean;
  /** True when nothing was attempted because email isn't set up. */
  skipped?: boolean;
  kind: EmailKind;
  to: string;
  /** Plain-language reason when `sent` is false. */
  error?: string;
  code?: string;
  at: string;
}

export interface EmailLogEntry extends EmailResult {
  id: number;
  subject: string;
  /** What the email was about, e.g. "Booking #12". */
  ref?: string;
}

const CLINIC_NAME = 'Kayal Dental Tourism';
const CLINIC_PHONE = '+91 93611 96419';
const WHATSAPP_URL = 'https://wa.me/919361196419';

/* ── Configuration ──────────────────────────────────────────── */

const splitList = (v?: string) =>
  (v || '')
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);

export const getEmailConfig = () => {
  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = (process.env.SMTP_USER || '').trim();
  let pass = process.env.SMTP_PASS || '';
  // Google shows App Passwords as "abcd efgh ijkl mnop"; the spaces are not part of it.
  if (/gmail\.com$/i.test(host)) pass = pass.replace(/\s+/g, '');
  const clinicTo = splitList(process.env.CLINIC_EMAIL).filter(isValidEmail);
  if (!clinicTo.length && isValidEmail(user)) clinicTo.push(user);
  const fromName = (process.env.MAIL_FROM_NAME || CLINIC_NAME).replace(/["\r\n]/g, '').trim() || CLINIC_NAME;
  const missing = [!user && 'SMTP_USER', !pass && 'SMTP_PASS'].filter(Boolean) as string[];
  return { host, port, secure, user, pass, clinicTo, fromName, missing, configured: missing.length === 0 };
};

export const isEmailConfigured = () => getEmailConfig().configured;

const notSetUp = (missing: string[]) =>
  `Email is not set up: ${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} missing on the server.`;

/**
 * Address used for "Open in admin panel" links. NEXT_PUBLIC_* values are fixed at build time
 * (a build made on a laptop would carry http://localhost:3000), so links go to the live site
 * unless SITE_URL is set on the server.
 */
const siteUrl = () => (process.env.SITE_URL || 'https://kayaldentalcare.com').replace(/\/+$/, '');

/* ── Transport (one per settings combination, reused between sends) ── */

let cached: { key: string; transporter: Transporter } | null = null;

const getTransporter = (cfg: ReturnType<typeof getEmailConfig>) => {
  const key = [cfg.host, cfg.port, cfg.secure, cfg.user, cfg.pass].join('|');
  if (cached?.key !== key) {
    cached = {
      key,
      transporter: nodemailer.createTransport({
        host: cfg.host,
        port: cfg.port,
        secure: cfg.secure,
        // On port 587, refuse to send the password over an unencrypted connection.
        requireTLS: !cfg.secure,
        auth: { user: cfg.user, pass: cfg.pass },
        // Fail in seconds rather than minutes when the server can't be reached.
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      }),
    };
  }
  return cached.transporter;
};

/* ── Errors ─────────────────────────────────────────────────── */

type MailError = { code?: string; responseCode?: number; response?: string; message?: string };

/** Network trouble or a temporary (4xx) server refusal: worth one more try. */
const isTransient = (e: MailError) =>
  ['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS'].includes(e.code || '') ||
  (!!e.responseCode && e.responseCode >= 400 && e.responseCode < 500);

/** Turn an SMTP error into a sentence the clinic staff can act on. */
export const describeEmailError = (err: unknown, to?: string): string => {
  const e = (err || {}) as MailError;
  const cfg = getEmailConfig();
  const text = `${e.response || ''} ${e.message || ''}`;
  if (e.code === 'EAUTH' || e.responseCode === 535 || e.responseCode === 534) {
    return /gmail/i.test(cfg.host)
      ? 'Gmail rejected the login. Check SMTP_USER and SMTP_PASS on the server: SMTP_PASS must be a Google App Password (Google Account → Security → 2-Step Verification → App passwords), not the normal Gmail password.'
      : 'The mail server rejected the login. Check SMTP_USER and SMTP_PASS on the server.';
  }
  if (/5\.4\.5|sending limit|quota/i.test(text)) {
    return 'The daily sending limit of this mailbox is reached (about 500 emails a day for a free Gmail account). Sending will work again within 24 hours.';
  }
  if (e.code === 'ETIMEDOUT' || e.code === 'ECONNECTION' || e.code === 'ESOCKET' || e.code === 'EDNS') {
    return `Could not connect to the mail server ${cfg.host}:${cfg.port}. The server may be down, or the hosting may block this port. Try again; if it keeps failing, set SMTP_PORT to ${cfg.port === 465 ? 587 : 465}.`;
  }
  if (e.code === 'ETLS' || e.code === 'EREQUIRETLS') {
    return 'The secure connection to the mail server failed. Use SMTP_PORT 587 (STARTTLS) or 465 (SSL).';
  }
  if (e.code === 'EENVELOPE' || e.responseCode === 550 || e.responseCode === 553) {
    return `The mail server refused the address${to ? ` ${to}` : ''}. Check that the email address is correct.`;
  }
  if (e.responseCode && e.responseCode >= 400 && e.responseCode < 500) {
    return 'The mail server is temporarily refusing emails. Please try again in a few minutes.';
  }
  return `The email could not be sent${e.code ? ` (${e.code})` : ''}. Please try again.`;
};

/* ── Delivery log + health (kept on globalThis so dev reloads don't reset it) ── */

interface EmailState {
  log: EmailLogEntry[];
  nextId: number;
  health: { ok: boolean; error?: string; checkedAt: string; key: string } | null;
}
const g = globalThis as typeof globalThis & { __kayalEmail?: EmailState };
const state: EmailState = (g.__kayalEmail ??= { log: [], nextId: 1, health: null });
const LOG_SIZE = 50;

const record = (entry: Omit<EmailLogEntry, 'id'>) => {
  state.log.unshift({ id: state.nextId++, ...entry });
  state.log.length = Math.min(state.log.length, LOG_SIZE);
};

export const recentEmails = () => state.log.slice();

const HEALTH_TTL = 10 * 60 * 1000;

/** Can we log in to the mail server? Cached for 10 minutes unless `force`. */
export const checkEmailHealth = async (force = false) => {
  const cfg = getEmailConfig();
  const key = [cfg.host, cfg.port, cfg.user, cfg.pass].join('|');
  const base = {
    configured: cfg.configured,
    missing: cfg.missing,
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    from: cfg.user,
    clinicTo: cfg.clinicTo,
  };
  if (!cfg.configured) {
    return {
      ...base,
      ok: false,
      error: notSetUp(cfg.missing),
      checkedAt: new Date().toISOString(),
    };
  }
  const fresh = state.health && state.health.key === key && Date.now() - Date.parse(state.health.checkedAt) < HEALTH_TTL;
  if (force || !fresh) {
    try {
      await getTransporter(cfg).verify();
      state.health = { ok: true, checkedAt: new Date().toISOString(), key };
    } catch (err) {
      console.error('[Email] SMTP check failed:', (err as MailError).code, (err as MailError).response || (err as Error).message);
      state.health = { ok: false, error: describeEmailError(err), checkedAt: new Date().toISOString(), key };
    }
  }
  const h = state.health!;
  return { ...base, ok: h.ok, error: h.error, checkedAt: h.checkedAt };
};

/* ── Sending ────────────────────────────────────────────────── */

interface Outgoing {
  kind: EmailKind;
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  ref?: string;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Send one email; never throws. Retries once on network / temporary errors. */
export const deliver = async (msg: Outgoing): Promise<EmailResult> => {
  const cfg = getEmailConfig();
  const toList = (Array.isArray(msg.to) ? msg.to : [msg.to]).filter(Boolean);
  const to = toList.join(', ');
  const subject = msg.subject.replace(/[\r\n]+/g, ' ').trim();
  const at = () => new Date().toISOString();
  const done = (r: EmailResult) => {
    record({ ...r, subject, ref: msg.ref });
    return r;
  };

  if (!cfg.configured) {
    const error = notSetUp(cfg.missing);
    console.warn(`[Email] Skipped "${subject}" to ${to || '(nobody)'}: ${error}`);
    return done({ sent: false, skipped: true, kind: msg.kind, to, error, code: 'ENOTCONFIGURED', at: at() });
  }
  const bad = toList.find((a) => !isValidEmail(a));
  if (!toList.length || bad) {
    return done({ sent: false, kind: msg.kind, to, error: `"${bad || '(empty)'}" is not a valid email address.`, code: 'EADDRESS', at: at() });
  }

  const transporter = getTransporter(cfg);
  for (let attempt = 1; ; attempt++) {
    try {
      await transporter.sendMail({
        from: { name: cfg.fromName, address: cfg.user },
        to: toList,
        replyTo: msg.replyTo && isValidEmail(msg.replyTo) ? msg.replyTo : undefined,
        subject,
        html: msg.html,
        text: msg.text,
      });
      console.log(`[Email] Sent "${subject}" to ${to}`);
      if (state.health?.ok === false) state.health = null; // a success clears a stale failed check
      return done({ sent: true, kind: msg.kind, to, at: at() });
    } catch (err) {
      const e = err as MailError;
      if (attempt < 2 && isTransient(e)) {
        console.warn(`[Email] Attempt ${attempt} failed (${e.code || e.responseCode}), retrying…`);
        await wait(1500);
        continue;
      }
      console.error(`[Email] Failed "${subject}" to ${to}:`, e.code, e.responseCode, e.response || e.message);
      const error = describeEmailError(err, to);
      if (e.code === 'EAUTH') state.health = { ok: false, error, checkedAt: at(), key: '' };
      return done({ sent: false, kind: msg.kind, to, error, code: e.code || String(e.responseCode || 'ERROR'), at: at() });
    }
  }
};

/* ── Templates ──────────────────────────────────────────────── */

const esc = escapeHtml;
/** Escape and keep line breaks. */
const escMultiline = (v: unknown) => esc(v).replace(/\r?\n/g, '<br>');

/** Booking dates are stored as midnight UTC, so format them in UTC to keep the day right. */
const formatDate = (iso?: string | Date | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};
const nowInIndia = () =>
  new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }) + ' IST';

type Row = [label: string, value: string | null | undefined, html?: string];

const rowsHtml = (rows: Row[]) =>
  rows
    .filter(([, v, h]) => h || (v !== undefined && v !== null && v !== ''))
    .map(
      ([label, v, h]) => `<tr>
        <td style="padding:7px 0;color:#64748b;width:38%;vertical-align:top;">${esc(label)}</td>
        <td style="padding:7px 0;color:#0f172a;font-weight:600;">${h ?? escMultiline(v)}</td>
      </tr>`
    )
    .join('');

const rowsText = (rows: Row[]) =>
  rows
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([label, v]) => `${label}: ${v}`)
    .join('\n');

const button = (href: string, label: string, color = '#451271') =>
  `<a href="${esc(href)}" style="display:inline-block;background:${color};color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:50px;font-weight:700;font-size:14px;">${esc(label)}</a>`;

/** Shared frame for every email: header, body, footer. */
const layout = (o: { preheader: string; badge?: { text: string; color: string; bg: string }; heading: string; body: string; footer?: string }) => `<!DOCTYPE html>
<html><body style="margin:0;padding:24px 12px;background:#f1f5f9;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(o.preheader)}</span>
<div style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;">
  <div style="background:linear-gradient(135deg,#240840 0%,#451271 100%);padding:28px 24px;text-align:center;">
    <h1 style="color:#24E0E1;margin:0;font-size:24px;font-weight:800;">${CLINIC_NAME}</h1>
    <p style="color:rgba(255,255,255,0.85);margin:6px 0 0;font-size:13px;">Advanced Dental Care &amp; International Patient Tourism</p>
  </div>
  <div style="padding:28px 26px;">
    ${o.badge ? `<div style="display:inline-block;padding:6px 14px;border-radius:50px;background:${o.badge.bg};color:${o.badge.color};font-weight:700;font-size:12px;text-transform:uppercase;margin-bottom:14px;">${esc(o.badge.text)}</div>` : ''}
    <h2 style="color:#1e1b4b;margin:0 0 14px;font-size:21px;">${esc(o.heading)}</h2>
    ${o.body}
  </div>
  <div style="background:#f8fafc;padding:16px 24px;text-align:center;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;">
    ${o.footer ?? `Questions? Call or WhatsApp us at <strong style="color:#451271;">${CLINIC_PHONE}</strong>.<br>`}
    &copy; ${new Date().getFullYear()} ${CLINIC_NAME}
  </div>
</div>
</body></html>`;

const p = (html: string) => `<p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 14px;">${html}</p>`;
const box = (inner: string, title?: string) =>
  `<div style="background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin:20px 0;">
    ${title ? `<h3 style="margin:0 0 8px;color:#1e293b;font-size:15px;">${esc(title)}</h3>` : ''}
    <table style="width:100%;border-collapse:collapse;font-size:14px;">${inner}</table>
  </div>`;
const note = (label: string, text: string) =>
  `<div style="background:#faf5ff;border-left:4px solid #9333ea;padding:12px 16px;margin:20px 0;border-radius:0 8px 8px 0;">
    <strong style="color:#6b21a8;font-size:13px;text-transform:uppercase;">${esc(label)}</strong>
    <p style="margin:6px 0 0;color:#374151;font-size:14px;line-height:1.6;">${escMultiline(text)}</p>
  </div>`;
const textFooter = `\n\nQuestions? Call or WhatsApp us at ${CLINIC_PHONE} (${WHATSAPP_URL}).\n${CLINIC_NAME}`;

/* ── Bookings ───────────────────────────────────────────────── */

export interface BookingForEmail {
  id: number | string;
  type: 'appointment' | 'consultation';
  patientName: string;
  phone: string;
  email: string;
  serviceName?: string | null;
  doctorName?: string | null;
  appointmentDate?: string | Date | null;
  appointmentTime?: string | null;
  message?: string | null;
  attachments?: string | null;
  status?: string;
  adminNote?: string | null;
}

const attachmentCount = (raw?: string | null) => {
  if (!raw) return 0;
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.length : 0;
  } catch {
    return 0;
  }
};

const bookingRows = (b: BookingForEmail): Row[] =>
  b.type === 'consultation'
    ? [
        ['Reference', `#${b.id}`],
        ['Request', 'Free online consultation'],
        ['Service', b.serviceName],
      ]
    : [
        ['Reference', `#${b.id}`],
        ['Service', b.serviceName],
        ['Preferred date', formatDate(b.appointmentDate)],
        ['Preferred time', b.appointmentTime],
        ['Doctor', b.doctorName],
      ];

/** To the patient, right after they book. */
const bookingConfirmation = (b: BookingForEmail): Outgoing => {
  const isConsult = b.type === 'consultation';
  const subject = isConsult
    ? `We've received your consultation request - ${CLINIC_NAME}`
    : `We've received your appointment request - ${CLINIC_NAME}`;
  const intro = isConsult
    ? 'Thank you for requesting a free online consultation. Our dental specialists will review your details, photos and reports, and send you a personalised treatment plan with a cost estimate.'
    : 'Thank you for booking with us. Your appointment request is with our team now. We will confirm the date and time with you shortly, usually within 24 hours, by email or WhatsApp.';
  const rows = bookingRows(b);
  const html = layout({
    preheader: isConsult ? 'Your consultation request has reached our team.' : 'Your appointment request has reached our team.',
    badge: { text: isConsult ? 'Request received' : 'Awaiting confirmation', color: '#b45309', bg: '#fef3c7' },
    heading: isConsult ? 'Consultation request received' : 'Appointment request received',
    body:
      p(`Dear <strong>${esc(b.patientName)}</strong>,`) +
      p(esc(intro)) +
      box(rowsHtml(rows), isConsult ? 'Your request' : 'Your booking') +
      (b.message ? note('Your message', b.message) : '') +
      `<div style="text-align:center;margin:24px 0 8px;">${button(WHATSAPP_URL, 'Chat with us on WhatsApp', '#25D366')}</div>`,
  });
  const text =
    `Dear ${b.patientName},\n\n${intro}\n\n${rowsText(rows)}` + (b.message ? `\n\nYour message:\n${b.message}` : '') + textFooter;
  return { kind: 'booking-confirmation', to: b.email, subject, html, text, replyTo: getEmailConfig().clinicTo[0], ref: `Booking #${b.id}` };
};

/** To the clinic, so a new booking is never missed. Replying goes straight to the patient. */
const clinicBookingNotice = (b: BookingForEmail, clinicTo: string[]): Outgoing => {
  const isConsult = b.type === 'consultation';
  const when = isConsult ? '' : ` for ${formatDate(b.appointmentDate)}, ${b.appointmentTime || ''}`.trimEnd();
  const subject = isConsult
    ? `New online consultation #${b.id}: ${b.patientName}`
    : `New appointment #${b.id}: ${b.patientName}${when}`;
  const files = attachmentCount(b.attachments);
  const waNumber = b.phone.replace(/[^0-9]/g, '');
  const rows: Row[] = [
    ['Patient', b.patientName],
    ['Phone / WhatsApp', b.phone, `<a href="https://wa.me/${esc(waNumber)}" style="color:#0284c7;">${esc(b.phone)}</a>`],
    ['Email', b.email, `<a href="mailto:${esc(b.email)}" style="color:#0284c7;">${esc(b.email)}</a>`],
    ...bookingRows(b).filter(([label]) => label !== 'Reference'),
    ['Attachments', files ? `${files} file${files > 1 ? 's' : ''} (open in the admin panel)` : ''],
    ['Received', nowInIndia()],
  ];
  const adminUrl = `${siteUrl()}/admin/appointments`;
  const html = layout({
    preheader: `${b.patientName} ${isConsult ? 'requested an online consultation' : 'booked an appointment'}.`,
    badge: { text: isConsult ? 'New online consultation' : 'New clinic appointment', color: '#047857', bg: '#d1fae5' },
    heading: `${isConsult ? 'Online consultation' : 'Appointment'} #${b.id}`,
    body:
      box(rowsHtml(rows)) +
      (b.message ? note('Message from the patient', b.message) : '') +
      p('Reply to this email to answer the patient directly.') +
      `<div style="text-align:center;margin:20px 0 4px;">${button(adminUrl, 'Open in admin panel')}</div>`,
    footer: 'Automatic notice from the website booking form.<br>',
  });
  const text =
    `${isConsult ? 'New online consultation' : 'New clinic appointment'} #${b.id}\n\n${rowsText(rows)}` +
    (b.message ? `\n\nMessage:\n${b.message}` : '') +
    `\n\nOpen the admin panel: ${adminUrl}`;
  return { kind: 'clinic-booking', to: clinicTo, subject, html, text, replyTo: b.email, ref: `Booking #${b.id}` };
};

/** Patient confirmation + clinic notice, sent together. */
export const notifyNewBooking = async (b: BookingForEmail) => {
  const cfg = getEmailConfig();
  const [patient, clinic] = await Promise.all([deliver(bookingConfirmation(b)), deliver(clinicBookingNotice(b, cfg.clinicTo))]);
  return { patient, clinic };
};

/** Re-send the booking confirmation to the patient only. */
export const sendBookingConfirmation = (b: BookingForEmail) => deliver(bookingConfirmation(b));

/* ── Status updates (sent when the admin changes a booking) ── */

const STATUS_TEXT: Record<string, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  rescheduled: 'Rescheduled',
  completed: 'Completed',
  cancelled: 'Cancelled',
  new: 'New',
  under_review: 'Under Review',
  plan_sent: 'Treatment Plan Sent',
  booked_visit: 'Visit Booked',
  closed: 'Closed',
};

interface StatusCopy {
  subject: string;
  heading: string;
  color: string;
  bg: string;
  lines: (b: BookingForEmail) => string[];
  noteLabel?: string;
}

const STATUS_COPY: Record<string, StatusCopy> = {
  confirmed: {
    subject: 'Your appointment is confirmed',
    heading: 'Appointment confirmed',
    color: '#047857',
    bg: '#d1fae5',
    lines: (b) => [
      `Great news! Your appointment for ${b.serviceName || 'dental care'} is confirmed.`,
      'Please arrive 10–15 minutes before your appointment time.',
    ],
    noteLabel: 'Note from the clinic',
  },
  rescheduled: {
    subject: 'Your appointment has been rescheduled',
    heading: 'Appointment rescheduled',
    color: '#b45309',
    bg: '#fef3c7',
    lines: (b) => [
      `Your appointment for ${b.serviceName || 'dental care'} has moved to the new date and time below.`,
      'If the new time suits you, nothing else is needed. If not, contact us and we will find another slot.',
    ],
    noteLabel: 'Reason',
  },
  completed: {
    subject: 'Thank you for visiting us',
    heading: 'Treatment completed',
    color: '#1d4ed8',
    bg: '#dbeafe',
    lines: () => [
      `Thank you for trusting ${CLINIC_NAME} with your smile. We hope your treatment was comfortable.`,
      "Please keep following your doctor's after-care advice, and contact us any time if you have questions.",
    ],
    noteLabel: 'Note from your doctor',
  },
  cancelled: {
    subject: 'Your appointment has been cancelled',
    heading: 'Appointment cancelled',
    color: '#dc2626',
    bg: '#fee2e2',
    lines: (b) => [
      `Your appointment for ${b.serviceName || 'dental care'} has been cancelled.`,
      'If you did not ask for this, or would like a new date, please contact us.',
    ],
    noteLabel: 'Reason',
  },
  under_review: {
    subject: "We're reviewing your case",
    heading: 'Your case is under review',
    color: '#b45309',
    bg: '#fef3c7',
    lines: () => [
      'Our dental specialists are now reviewing your details, photos and reports.',
      'You will receive your personalised treatment plan and cost estimate shortly.',
    ],
  },
  plan_sent: {
    subject: 'Your treatment plan is ready',
    heading: 'Your treatment plan and estimate',
    color: '#047857',
    bg: '#d1fae5',
    lines: () => [
      'Our specialists have reviewed your case. Your recommended treatment plan and estimated cost are below.',
      "When you're ready, reply to this email or message us on WhatsApp, and we'll book your clinic visit and help with travel.",
    ],
    noteLabel: 'Treatment plan and estimate',
  },
  closed: {
    subject: 'Your online consultation',
    heading: 'Consultation closed',
    color: '#475569',
    bg: '#f1f5f9',
    lines: () => ["We've closed your online consultation request. If you'd like to continue in the future, just contact us."],
    noteLabel: 'Note',
  },
  new: {
    subject: "We've re-opened your consultation",
    heading: 'Consultation re-opened',
    color: '#451271',
    bg: '#f3e8ff',
    lines: () => ['Your online consultation request has been re-opened. Our team will review it and get back to you soon.'],
  },
  pending: {
    subject: 'Your appointment request is back under review',
    heading: 'Appointment under review',
    color: '#451271',
    bg: '#f3e8ff',
    lines: () => ['Your appointment request is open again. Our team will confirm the date and time with you shortly.'],
  },
};

/** The email for a booking's current status, with the clinic's note. */
const statusEmail = (b: BookingForEmail): Outgoing => {
  const status = b.status || 'pending';
  const copy: StatusCopy = STATUS_COPY[status] || {
    subject: 'Update on your booking',
    heading: 'Booking update',
    color: '#451271',
    bg: '#f3e8ff',
    lines: () => [`Your booking status is now: ${STATUS_TEXT[status] || status}.`],
  };
  const isConsult = b.type === 'consultation';
  const rows: Row[] = [
    ['Reference', `#${b.id}`],
    ['Service', b.serviceName || 'Dental consultation'],
    ...(isConsult
      ? []
      : ([
          ['Date', formatDate(b.appointmentDate)],
          ['Time', b.appointmentTime],
          ['Doctor', b.doctorName],
        ] as Row[])),
  ];
  const lines = copy.lines(b);
  const noteLabel = copy.noteLabel || 'Note from the clinic';
  const html = layout({
    preheader: lines[0],
    badge: { text: `Status: ${STATUS_TEXT[status] || status}`, color: copy.color, bg: copy.bg },
    heading: copy.heading,
    body:
      p(`Dear <strong>${esc(b.patientName)}</strong>,`) +
      lines.map((l) => p(esc(l))).join('') +
      (b.adminNote ? note(noteLabel, b.adminNote) : '') +
      box(rowsHtml(rows), isConsult ? 'Your consultation' : 'Your appointment') +
      `<div style="text-align:center;margin:24px 0 8px;">${button(WHATSAPP_URL, 'Chat with us on WhatsApp', '#25D366')}</div>`,
  });
  const text =
    `Dear ${b.patientName},\n\n${lines.join('\n\n')}` +
    (b.adminNote ? `\n\n${noteLabel}:\n${b.adminNote}` : '') +
    `\n\n${rowsText(rows)}` +
    textFooter;
  return {
    kind: 'status-update',
    to: b.email,
    subject: `${copy.subject} - ${CLINIC_NAME}`,
    html,
    text,
    // Patients who reply reach the clinic inbox.
    replyTo: getEmailConfig().clinicTo[0],
    ref: `Booking #${b.id}`,
  };
};

export const sendStatusEmail = (b: BookingForEmail) => deliver(statusEmail(b));

/* ── Contact-form messages ──────────────────────────────────── */

export interface MessageForEmail {
  id: number | string;
  name: string;
  email: string;
  phone?: string | null;
  subject?: string | null;
  message: string;
  rating?: number | null;
  hasVideo?: boolean;
}

/** "We got your message" to the visitor + "new message" notice to the clinic. */
export const notifyNewMessage = async (m: MessageForEmail) => {
  const cfg = getEmailConfig();
  const topic = m.subject || 'General Inquiry';

  const receiptText = 'Thank you for contacting us. We have received your message and our team will reply within 24 hours.';
  const receiptRows: Row[] = [
    ['Subject', topic],
    ['Your message', m.message],
  ];
  const receipt: Outgoing = {
    kind: 'message-receipt',
    to: m.email,
    subject: `Thank you for contacting ${CLINIC_NAME}`,
    html: layout({
      preheader: 'We have received your message.',
      heading: 'We have received your message',
      body: p(`Dear <strong>${esc(m.name)}</strong>,`) + p(esc(receiptText)) + box(rowsHtml(receiptRows)),
    }),
    text: `Dear ${m.name},\n\n${receiptText}\n\n${rowsText(receiptRows)}${textFooter}`,
    replyTo: cfg.clinicTo[0],
    ref: `Message #${m.id}`,
  };

  const waNumber = (m.phone || '').replace(/[^0-9]/g, '');
  const rows: Row[] = [
    ['From', m.name],
    ['Email', m.email, `<a href="mailto:${esc(m.email)}" style="color:#0284c7;">${esc(m.email)}</a>`],
    ['Phone / WhatsApp', m.phone, m.phone ? `<a href="https://wa.me/${esc(waNumber)}" style="color:#0284c7;">${esc(m.phone)}</a>` : undefined],
    ['Subject', topic],
    ['Rating', m.rating ? `${m.rating} / 5` : ''],
    ['Video', m.hasVideo ? 'Attached (open in the admin panel)' : ''],
    ['Received', nowInIndia()],
  ];
  const adminUrl = `${siteUrl()}/admin/feedback`;
  const clinic: Outgoing = {
    kind: 'clinic-message',
    to: cfg.clinicTo,
    subject: `New website message #${m.id}: ${m.name} (${topic})`,
    html: layout({
      preheader: `${m.name} sent a message from the website.`,
      badge: { text: 'New message', color: '#047857', bg: '#d1fae5' },
      heading: `Message from ${m.name}`,
      body:
        box(rowsHtml(rows)) +
        note('Message', m.message) +
        p('Reply to this email to answer directly.') +
        `<div style="text-align:center;margin:20px 0 4px;">${button(adminUrl, 'Open in admin panel')}</div>`,
      footer: 'Automatic notice from the website contact form.<br>',
    }),
    text: `New website message #${m.id}\n\n${rowsText(rows)}\n\nMessage:\n${m.message}\n\nOpen the admin panel: ${adminUrl}`,
    replyTo: m.email,
    ref: `Message #${m.id}`,
  };

  const [patient, clinicResult] = await Promise.all([deliver(receipt), deliver(clinic)]);
  return { patient, clinic: clinicResult };
};

/* ── Test email (admin "Send test email" button) ────────────── */

export const sendTestEmail = () => {
  const cfg = getEmailConfig();
  const rows: Row[] = [
    ['Mail server', `${cfg.host}:${cfg.port} (${cfg.secure ? 'SSL' : 'STARTTLS'})`],
    ['Sent from', cfg.user],
    ['Booking notices go to', cfg.clinicTo.join(', ')],
    ['Sent at', nowInIndia()],
  ];
  return deliver({
    kind: 'test',
    to: cfg.clinicTo,
    subject: `Test email from the ${CLINIC_NAME} website`,
    html: layout({
      preheader: 'Website email is working.',
      badge: { text: 'Test', color: '#047857', bg: '#d1fae5' },
      heading: 'Website email is working',
      body: p('This test was sent from the admin panel. Booking and message notices will arrive at this inbox.') + box(rowsHtml(rows)),
      footer: '',
    }),
    text: `Website email is working.\n\n${rowsText(rows)}`,
    ref: 'Test',
  });
};
