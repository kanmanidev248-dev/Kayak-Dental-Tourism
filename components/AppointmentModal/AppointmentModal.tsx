'use client';

import React, { useEffect, useState } from 'react';
import { X, CalendarClock, User, Phone, Mail, Stethoscope, CheckCircle, ArrowRight, MessageSquare, Loader2 } from 'lucide-react';
import { appointmentsAPI, servicesAPI } from '@/lib/api';
import { sendRealtimeEmail } from '@/lib/emailjs';
import {
  COUNTRY_PHONE_LIST,
  getCountryConfig,
  validatePhoneNumber,
  validateEmail,
  validateFullName,
} from '@/lib/phoneValidation';
import '@/styles/AppointmentModal.css';

/**
 * The one booking form used by every "Book Appointment" button on the site.
 * Patients don't choose a doctor — the clinic assigns one when confirming.
 */
interface Props {
  onClose: () => void;
  /** Optional: pre-fill the treatment when opened from a treatment page. */
  preselectedService?: string;
}

const TIME_SLOTS = [
  '9:00 AM', '9:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM',
  '12:00 PM', '12:30 PM', '2:00 PM', '2:30 PM', '3:00 PM', '3:30 PM',
  '4:00 PM', '4:30 PM', '5:00 PM', '5:30 PM', '6:00 PM', '6:30 PM',
];

const SERVICE_OPTIONS = [
  'Dental Implants', 'Teeth Alignment', 'Teeth Replacement', 'Smile Designing',
  'Root Canal Treatment', 'Teeth Whitening', 'Braces', 'Clear Aligners',
  'General Dental Check-up', 'Pediatric Dentistry', 'Emergency Dental Care',
];

const localDateStr = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const slotKey = (t: string) => t.replace(/\s+/g, ' ').trim().toUpperCase();

const AppointmentModal: React.FC<Props> = ({ onClose, preselectedService }) => {
  const [form, setForm] = useState({
    patientName: '',
    phone: '',
    email: '',
    serviceName: preselectedService || '',
    appointmentDate: '',
    appointmentTime: '',
    message: '',
  });
  const [selectedCountry, setSelectedCountry] = useState('India');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [bookedTimes, setBookedTimes] = useState<string[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [serviceList, setServiceList] = useState<string[]>(SERVICE_OPTIONS);

  const countryConfig = getCountryConfig(selectedCountry);
  const maxPhoneDigits = Math.max(...(countryConfig.digitLengths || [10]));

  // Treatments come from the admin-managed list (built-in list only if the server is unreachable).
  useEffect(() => {
    servicesAPI
      .getAll()
      .then((r) => {
        const names: string[] = Array.isArray(r.data?.data) ? r.data.data.map((s: { name: string }) => s.name) : [];
        if (names.length) setServiceList(names);
      })
      .catch(() => undefined);
  }, []);

  // Close on Escape and lock background scrolling while the dialog is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  // Load already-taken times for the chosen date.
  useEffect(() => {
    if (!form.appointmentDate) return;
    let alive = true;
    setSlotsLoading(true);
    appointmentsAPI
      .getBookedSlots(form.appointmentDate)
      .then((res) => {
        if (!alive) return;
        const booked: string[] = Array.isArray(res.data?.bookedTimes) ? res.data.bookedTimes.map(slotKey) : [];
        setBookedTimes(booked);
        setForm((prev) => (prev.appointmentTime && booked.includes(slotKey(prev.appointmentTime)) ? { ...prev, appointmentTime: '' } : prev));
      })
      .catch(() => alive && setBookedTimes([]))
      .finally(() => alive && setSlotsLoading(false));
    return () => { alive = false; };
  }, [form.appointmentDate]);

  const isBooked = (slot: string) => bookedTimes.includes(slotKey(slot));
  const freeSlots = TIME_SLOTS.filter((s) => !isBooked(s));

  const minDate = new Date();
  minDate.setDate(minDate.getDate() + 1);
  const minDateStr = localDateStr(minDate);

  const validateSingleField = (name: string, value: string, country = selectedCountry) => {
    switch (name) {
      case 'patientName':
        return validateFullName(value).error || '';
      case 'phone':
        return validatePhoneNumber(value, country).error || '';
      case 'email':
        return validateEmail(value).error || '';
      case 'serviceName':
        return !value ? 'Please select a treatment' : '';
      default:
        return '';
    }
  };

  /** Date & time share one field, so they share one error message. */
  const dateTimeError = (date: string, time: string) => {
    if (!date) return 'Please choose a date and time';
    if (date < minDateStr) return 'Please choose a date from tomorrow onwards';
    if (!time) return 'Please choose a time';
    return '';
  };

  const validateAll = () => {
    const e: Record<string, string> = {};
    for (const field of ['patientName', 'phone', 'email', 'serviceName'] as const) {
      const err = validateSingleField(field, form[field]);
      if (err) e[field] = err;
    }
    const dt = dateTimeError(form.appointmentDate, form.appointmentTime);
    if (dt) e.dateTime = dt;
    return e;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name } = e.target;
    let { value } = e.target;
    if (name === 'phone') value = value.replace(/\D/g, '').slice(0, maxPhoneDigits);

    if (name === 'appointmentDate' || name === 'appointmentTime') {
      const next = {
        ...form,
        [name]: value,
        // A new date invalidates the previously chosen time.
        ...(name === 'appointmentDate' ? { appointmentTime: '' } : {}),
      };
      setForm(next);
      if (touched.dateTime || errors.dateTime) {
        setErrors((prev) => ({ ...prev, dateTime: dateTimeError(next.appointmentDate, next.appointmentTime) }));
      }
      return;
    }

    setForm((prev) => ({ ...prev, [name]: value }));
    if (touched[name] || errors[name]) setErrors((prev) => ({ ...prev, [name]: validateSingleField(name, value) }));
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
    setErrors((prev) => ({ ...prev, [name]: validateSingleField(name, value) }));
  };

  const handleCountryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newCountry = e.target.value;
    setSelectedCountry(newCountry);
    const newMax = Math.max(...(getCountryConfig(newCountry).digitLengths || [10]));
    const phone = form.phone.slice(0, newMax);
    setForm((prev) => ({ ...prev, phone }));
    if (phone.trim()) setErrors((prev) => ({ ...prev, phone: validateSingleField('phone', phone, newCountry) }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ patientName: true, phone: true, email: true, serviceName: true, dateTime: true });
    const errs = validateAll();
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    setErrors({});
    setLoading(true);

    const phoneResult = validatePhoneNumber(form.phone, selectedCountry);
    const fullPhone = phoneResult.formatted || `${countryConfig.code} ${form.phone.trim()}`;

    try {
      await appointmentsAPI.create({ ...form, phone: fullPhone });
    } catch (err: any) {
      const status = err?.response?.status;
      const msg = err?.response?.data?.message;
      if (status === 409) {
        setErrors({ dateTime: msg || 'This time was just booked. Please choose another time.' });
        try {
          const res = await appointmentsAPI.getBookedSlots(form.appointmentDate);
          if (Array.isArray(res.data?.bookedTimes)) setBookedTimes(res.data.bookedTimes.map(slotKey));
        } catch { /* ignore */ }
        setForm((prev) => ({ ...prev, appointmentTime: '' }));
      } else {
        setErrors({ submit: msg || 'We could not complete your booking right now. Please check your connection and try again, or contact us on WhatsApp.' });
      }
      setLoading(false);
      return;
    }

    sendRealtimeEmail({
      name: form.patientName,
      email: form.email,
      phone: fullPhone,
      subject: `Appointment Booking - ${form.serviceName}`,
      message: `Appointment for ${form.serviceName} on ${form.appointmentDate} at ${form.appointmentTime}. ${form.message || ''}`,
    }).catch((emailErr) => console.warn('Email notification error:', emailErr));

    setLoading(false);
    setSuccess(true);
  };

  const fieldError = (name: string) =>
    errors[name] ? <span className="form-error" role="alert">{errors[name]}</span> : null;

  return (
    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="appointment-modal" role="dialog" aria-modal="true" aria-labelledby="appointment-modal-title">
        <div className="appointment-modal__header">
          <div>
            <h2 id="appointment-modal-title" className="appointment-modal__title">Book an Appointment</h2>
            <p className="appointment-modal__subtitle">Fill in your details and we&rsquo;ll confirm your slot</p>
          </div>
          <button type="button" className="appointment-modal__close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        {success ? (
          <div className="appointment-modal__success">
            <div className="appointment-modal__success-icon">
              <CheckCircle size={48} />
            </div>
            <h3>Appointment Request Submitted!</h3>
            <p>
              Your request for <strong>{form.serviceName}</strong> on{' '}
              <strong>{new Date(`${form.appointmentDate}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</strong>{' '}
              at <strong>{form.appointmentTime}</strong> has been received. Our clinic team will contact you shortly to confirm.
            </p>
            <button type="button" className="btn btn-purple" onClick={onClose}>Close</button>
          </div>
        ) : (
          <form className="appointment-modal__form" onSubmit={handleSubmit} noValidate>
            <div className="appt-form__grid">
              {/* Name */}
              <div className="form-group">
                <label className="form-label" htmlFor="appt-name"><User size={14} /> Patient Name *</label>
                <input
                  id="appt-name"
                  className={`form-input ${errors.patientName ? 'error' : ''}`}
                  type="text"
                  name="patientName"
                  autoComplete="name"
                  placeholder="Your full name"
                  value={form.patientName}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  maxLength={60}
                  aria-invalid={!!errors.patientName}
                />
                {fieldError('patientName')}
              </div>

              {/* Phone */}
              <div className="form-group">
                <label className="form-label" htmlFor="appt-phone"><Phone size={14} /> Phone Number *</label>
                <div className="appt-phone">
                  <select className="form-input appt-phone__code" value={selectedCountry} onChange={handleCountryChange} aria-label="Country code">
                    {COUNTRY_PHONE_LIST.map((c) => (
                      <option key={c.id} value={c.id}>{c.flag} {c.code}</option>
                    ))}
                  </select>
                  <input
                    id="appt-phone"
                    className={`form-input ${errors.phone ? 'error' : ''}`}
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    name="phone"
                    placeholder={countryConfig.placeholder}
                    value={form.phone}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    maxLength={maxPhoneDigits}
                    aria-invalid={!!errors.phone}
                  />
                </div>
                {fieldError('phone')}
              </div>

              {/* Email */}
              <div className="form-group">
                <label className="form-label" htmlFor="appt-email"><Mail size={14} /> Email Address *</label>
                <input
                  id="appt-email"
                  className={`form-input ${errors.email ? 'error' : ''}`}
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder="your@email.com"
                  value={form.email}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-invalid={!!errors.email}
                />
                {fieldError('email')}
              </div>

              {/* Treatment */}
              <div className="form-group">
                <label className="form-label" htmlFor="appt-service"><Stethoscope size={14} /> Select Service *</label>
                <select
                  id="appt-service"
                  className={`form-input ${errors.serviceName ? 'error' : ''}`}
                  name="serviceName"
                  value={form.serviceName}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-invalid={!!errors.serviceName}
                >
                  <option value="">Choose a service</option>
                  {serviceList.map((s) => <option key={s} value={s}>{s}</option>)}
                  {form.serviceName && !serviceList.includes(form.serviceName) && (
                    <option value={form.serviceName}>{form.serviceName}</option>
                  )}
                </select>
                {fieldError('serviceName')}
              </div>

              {/* Preferred date & time — one field */}
              <div className="form-group appt-form__full">
                <label className="form-label" htmlFor="appt-date"><CalendarClock size={14} /> Preferred Date &amp; Time *</label>
                <div className={`appt-datetime ${errors.dateTime ? 'error' : ''}`}>
                  <input
                    id="appt-date"
                    className="appt-datetime__date"
                    type="date"
                    name="appointmentDate"
                    min={minDateStr}
                    value={form.appointmentDate}
                    onChange={handleChange}
                    aria-label="Preferred date"
                    aria-invalid={!!errors.dateTime}
                  />
                  <span className="appt-datetime__divider" aria-hidden="true" />
                  <select
                    className="appt-datetime__time"
                    name="appointmentTime"
                    value={form.appointmentTime}
                    onChange={handleChange}
                    disabled={!form.appointmentDate || slotsLoading || freeSlots.length === 0}
                    aria-label="Preferred time"
                    aria-invalid={!!errors.dateTime}
                  >
                    {!form.appointmentDate ? (
                      <option value="">Select date first</option>
                    ) : slotsLoading ? (
                      <option value="">Checking times…</option>
                    ) : freeSlots.length === 0 ? (
                      <option value="">Fully booked — pick another date</option>
                    ) : (
                      <>
                        <option value="">Choose a time</option>
                        {TIME_SLOTS.map((slot) => (
                          <option key={slot} value={slot} disabled={isBooked(slot)}>
                            {slot}{isBooked(slot) ? ' — booked' : ''}
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                  {slotsLoading && <Loader2 size={15} className="spin appt-datetime__spinner" aria-hidden="true" />}
                </div>
                {fieldError('dateTime')}
              </div>

              {/* Message */}
              <div className="form-group appt-form__full">
                <label className="form-label" htmlFor="appt-message"><MessageSquare size={14} /> Additional Information</label>
                <textarea
                  id="appt-message"
                  className="form-input"
                  name="message"
                  rows={2}
                  maxLength={1000}
                  placeholder="Any specific concerns or information..."
                  value={form.message}
                  onChange={handleChange}
                />
              </div>
            </div>

            {errors.submit && <div role="alert" className="appt-alert">{errors.submit}</div>}

            <button type="submit" className="btn btn-purple btn-lg w-full appt-submit" disabled={loading}>
              {loading ? (
                <><Loader2 size={18} className="spin" /> Submitting…</>
              ) : (
                <>Book Appointment <ArrowRight size={18} /></>
              )}
            </button>
            <p className="appt-privacy">
              By booking you agree to our <a href="/privacy-policy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.
            </p>
          </form>
        )}
      </div>
    </div>
  );
};

export default AppointmentModal;
