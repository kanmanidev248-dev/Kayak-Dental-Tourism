'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Search, Trash2, ChevronDown, RefreshCw, Eye, Image as ImageIcon, FileText, Download, ExternalLink, X, Phone, Mail, CheckCircle2, Clock, Check, AlertCircle, Calendar, Monitor, Stethoscope, Send, ClipboardList, Archive } from 'lucide-react';
import toast from 'react-hot-toast';
import AdminLayout from '@/components/AdminLayout/AdminLayout';
import '@/styles/BookingTabs.css';
import { appointmentsAPI } from '@/lib/api';
import { EmailHealthBanner, LoadErrorBanner, loadErrorMessage, showEmailResult } from '@/components/AdminLayout/AdminAlerts';
import type { Appointment, BookingType, EmailResult } from '@/lib/types';
import {
  ALLOWED_STATUS_TRANSITIONS,
  STATUS_LABELS,
  STATUS_ACTION_LABELS,
  STATUS_FLOWS,
  STATUS_PIPELINE,
  STATUS_STYLE,
  bookingTypeOf,
} from '@/lib/types';

/** Clinic time slots offered when rescheduling or booking a visit. */
const CLINIC_TIME_SLOTS = [
  '9:00 AM', '9:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM',
  '12:00 PM', '12:30 PM', '2:00 PM', '2:30 PM', '3:00 PM', '3:30 PM',
  '4:00 PM', '4:30 PM', '5:00 PM', '5:30 PM', '6:00 PM', '6:30 PM',
];

type TabKey = 'all' | BookingType;

/** Small pill showing whether a booking is a clinic visit or an online consultation. */
const TypeBadge: React.FC<{ type: BookingType }> = ({ type }) => (
  <span
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 4,
      padding: '1px 7px',
      borderRadius: 999,
      fontSize: '0.68rem',
      fontWeight: 700,
      whiteSpace: 'nowrap',
      background: type === 'consultation' ? '#ecfeff' : '#f5f3ff',
      color: type === 'consultation' ? '#0e7490' : '#6d28d9',
      border: `1px solid ${type === 'consultation' ? '#a5f3fc' : '#ddd6fe'}`,
    }}
  >
    {type === 'consultation' ? <Monitor size={11} /> : <Stethoscope size={11} />}
    {type === 'consultation' ? 'Online' : 'Clinic'}
  </span>
);

interface AttachmentItem {
  name: string;
  filename?: string;
  url: string;
  size?: number;
  type?: string;
}

const API_BASE_URL = '/api';

const resolveUrl = (url?: string): string => {
  if (!url) return '';
  if (url.startsWith('data:') || url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  const cleanBase = API_BASE_URL.replace(/\/api\/?$/, '').replace(/\/+$/, '');
  const cleanPath = url.startsWith('/') ? url : `/${url}`;
  return `${cleanBase}${cleanPath}`;
};

const parseAttachments = (raw?: string): AttachmentItem[] => {
  if (!raw) return [];
  let items: AttachmentItem[] = [];
  if (Array.isArray(raw)) {
    items = raw;
  } else {
    try {
      const parsed = JSON.parse(raw);
      items = Array.isArray(parsed) ? parsed : [];
    } catch {
      items = [];
    }
  }
  return items.map((att) => ({
    ...att,
    url: resolveUrl(att.url),
  }));
};

const handleDownload = async (url: string, fileName: string, e?: React.MouseEvent) => {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const toastId = toast.loading(`Downloading ${fileName}...`);
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Download failed');
    const blob = await response.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName || 'download';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(blobUrl);
    toast.success('Downloaded successfully!', { id: toastId });
  } catch (err) {
    console.error('Download error:', err);
    toast.error('Direct download blocked by browser. Opening file directly...', { id: toastId });
    window.open(url, '_blank');
  }
};

const isImageFile = (att: AttachmentItem) => {
  if (att.type?.startsWith('image/')) return true;
  if (att.url?.startsWith('data:image/')) return true;
  return /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(att.url || att.name);
};

const AdminAppointments: React.FC = () => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [activeTab, setActiveTab] = useState<TabKey>('all');

  // "Book Visit" reuses the reschedule dialog (same date + time picker).
  const [scheduleMode, setScheduleMode] = useState<'reschedule' | 'bookVisit'>('reschedule');

  // Note dialog for "Send Plan" (treatment plan text) and "Close" (reason)
  const [noteModal, setNoteModal] = useState<{ appt: Appointment; status: 'plan_sent' | 'closed' } | null>(null);
  const [noteText, setNoteText] = useState('');
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [loadError, setLoadError] = useState<string>('');
  const [selectedAppt, setSelectedAppt] = useState<Appointment | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{ url: string; name: string } | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const knownIdsRef = useRef<Set<string> | null>(null);

  // Reschedule Modal State
  const [rescheduleModalAppt, setRescheduleModalAppt] = useState<Appointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleTime, setRescheduleTime] = useState<string>('10:00 AM');
  const [rescheduleNote, setRescheduleNote] = useState<string>('');

  // Cancel Modal State
  const [cancelModalAppt, setCancelModalAppt] = useState<Appointment | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('Patient unable to arrange treatment fees / budget');
  const [cancelCustomNote, setCancelCustomNote] = useState<string>('');

  const fetchData = (showLoading = false) => {
    if (showLoading) setLoading(true);
    const params: Record<string, string | number> = { limit: 500 };
    // Status and type filters are applied in the page so tab counts stay accurate.

    appointmentsAPI
      .getAll(params)
      .then((r) => {
        // The server is the only source of truth: no copies kept in this browser.
        const merged: Appointment[] = (r.data?.data || []).filter((a: Appointment) => a.serviceName !== 'General Inquiry');

        if (knownIdsRef.current) {
          const newItems = merged.filter((a) => !knownIdsRef.current!.has(a._id));
          if (newItems.length > 0) {
            newItems.forEach((n) => {
              toast.success(`🔔 New Appointment: ${n.patientName} (${n.serviceName || 'Consultation'})`, {
                duration: 5000,
                icon: '📅',
              });
            });
          }
        }
        knownIdsRef.current = new Set(merged.map((a) => a._id));

        setAppointments(merged);
        setLastUpdated(new Date().toLocaleTimeString());
        setLoadError('');
      })
      .catch((err) => {
        // Keep whatever is already on screen and say so, instead of showing stale or empty data silently.
        setLoadError(loadErrorMessage(err, 'bookings'));
      })
      .finally(() => {
        if (showLoading) setLoading(false);
      });
  };

  useEffect(() => {
    // Older versions kept a copy of the bookings in this browser; it is no longer used.
    try {
      localStorage.removeItem('kayal_local_appointments');
    } catch { /* storage unavailable */ }
    fetchData(true);
    // Load once; afterwards data reloads only via the Refresh button (no auto-refresh).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStatusChange = async (
    id: string,
    newStatus: string,
    options?: {
      date?: string;
      time?: string;
      adminNote?: string;
    }
  ): Promise<boolean> => {
    const appt = appointments.find((a) => a._id === id);
    if (!appt) return false;

    if (appt.status === newStatus && !options?.date && !options?.time) return true;

    const allowed = ALLOWED_STATUS_TRANSITIONS[appt.status] || [];
    if (!allowed.includes(newStatus) && appt.status !== newStatus) {
      toast.error(
        `This booking can't move from "${STATUS_LABELS[appt.status] || appt.status}" straight to "${STATUS_LABELS[newStatus] || newStatus}". Next step: ${allowed.map((s) => STATUS_LABELS[s] || s).join(' or ') || 'none'}`,
        { duration: 5000 }
      );
      return false;
    }

    setUpdatingStatusId(id);
    const label = STATUS_LABELS[newStatus] || newStatus;
    const toastId = toast.loading(`Updating status to "${label}" and emailing the patient…`);

    try {
      // The server saves the change, then emails the patient and reports how that went.
      const payload: Record<string, any> = { status: newStatus };
      if (options?.date) payload.appointmentDate = options.date;
      if (options?.time) payload.appointmentTime = options.time;
      if (options?.adminNote !== undefined) payload.adminNote = options.adminNote;

      const res = await appointmentsAPI.update(id, payload);
      const saved: Appointment = res.data?.data || {
        ...appt,
        status: newStatus as Appointment['status'],
        appointmentDate: options?.date || appt.appointmentDate,
        appointmentTime: options?.time || appt.appointmentTime,
        adminNote: options?.adminNote !== undefined ? options.adminNote : appt.adminNote,
      };
      setAppointments((prev) => prev.map((a) => (a._id === id ? { ...a, ...saved } : a)));
      setSelectedAppt((prev) => (prev && prev._id === id ? { ...prev, ...saved } : prev));

      showEmailResult(`Status updated to "${label}".`, res.data?.email as EmailResult | undefined, toastId, () => resendEmail(saved));
      return true;
    } catch (err: any) {
      console.error('Status update error:', err);
      // Nothing was saved, so the list stays as it was.
      const msg = err.response?.data?.message || (err.response ? 'The status could not be changed. Please try again.' : 'The status was not changed. Please check the internet connection and try again.');
      toast.error(msg, { id: toastId, duration: 6000 });
      return false;
    } finally {
      setUpdatingStatusId(null);
    }
  };

  /** Send the patient's current status email (or booking confirmation) again. */
  const resendEmail = async (appt: Appointment, kind: 'status' | 'confirmation' = 'status') => {
    if (!appt.email) {
      toast.error('This booking has no email address.');
      return;
    }
    const toastId = toast.loading(`Sending email to ${appt.email}…`);
    try {
      const res = await appointmentsAPI.resendEmail(appt._id, kind);
      showEmailResult('Email resent.', res.data?.email as EmailResult | undefined, toastId, () => resendEmail(appt, kind));
    } catch (err: any) {
      const email = err?.response?.data?.email as EmailResult | undefined;
      if (email) showEmailResult('Email not resent.', email, toastId, () => resendEmail(appt, kind));
      else toast.error(err?.response?.data?.message || 'The email could not be sent. Please check the internet connection and try again.', { id: toastId, duration: 6000 });
    }
  };

  /** Single entry point for every status change: opens the right dialog when extra input is needed. */
  const requestStatusChange = (appt: Appointment, next: string) => {
    if (next === 'rescheduled') return openRescheduleModal(appt);
    if (next === 'cancelled') return openCancelModal(appt);
    if (next === 'booked_visit') return openBookVisitModal(appt);
    if (next === 'plan_sent' || next === 'closed') {
      setNoteModal({ appt, status: next });
      setNoteText(next === 'plan_sent' ? appt.adminNote || '' : 'Patient did not respond to the treatment plan');
      return;
    }
    handleStatusChange(appt._id, next);
  };

  const submitNote = async () => {
    if (!noteModal) return;
    if (noteModal.status === 'plan_sent' && noteText.trim().length < 10) {
      toast.error('Please write the treatment plan and estimated cost (it is emailed to the patient).');
      return;
    }
    // On failure the dialog stays open so the typed plan isn't lost.
    if (await handleStatusChange(noteModal.appt._id, noteModal.status, { adminNote: noteText.trim() })) setNoteModal(null);
  };

  const openBookVisitModal = (appt: Appointment) => {
    setScheduleMode('bookVisit');
    setRescheduleModalAppt(appt);
    setRescheduleDate('');
    setRescheduleTime('10:00 AM');
    setRescheduleNote('');
  };

  /** Consultation → confirmed clinic appointment (server creates the linked booking). */
  const submitBookVisit = async () => {
    const appt = rescheduleModalAppt;
    if (!appt) return;
    if (!rescheduleDate) {
      toast.error('Please select the visit date');
      return;
    }
    setUpdatingStatusId(appt._id);
    const toastId = toast.loading('Booking clinic visit…');
    try {
      const res = await appointmentsAPI.bookVisit(appt._id, {
        appointmentDate: rescheduleDate,
        appointmentTime: rescheduleTime,
        serviceName: appt.serviceName && appt.serviceName !== 'Free Online Consultation' ? appt.serviceName : undefined,
        adminNote: rescheduleNote || undefined,
      });
      const visit: Appointment | undefined = res.data?.data?.appointment;
      showEmailResult(
        `Clinic visit booked for ${appt.patientName} and added to Clinic Appointments as Confirmed.`,
        res.data?.email as EmailResult | undefined,
        toastId,
        visit ? () => resendEmail(visit) : undefined
      );
      setRescheduleModalAppt(null);
      setSelectedAppt(null);
      fetchData(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not book the visit', { id: toastId, duration: 4500 });
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const openRescheduleModal = (appt: Appointment) => {
    setScheduleMode('reschedule');
    setRescheduleModalAppt(appt);
    try {
      const d = new Date(appt.appointmentDate);
      setRescheduleDate(!isNaN(d.getTime()) ? d.toISOString().split('T')[0] : '');
    } catch {
      setRescheduleDate('');
    }
    setRescheduleTime(CLINIC_TIME_SLOTS.includes(appt.appointmentTime) ? appt.appointmentTime : '10:00 AM');
    setRescheduleNote(appt.adminNote || 'Doctor unavailable on requested date, shifted to next available slot.');
  };

  const submitReschedule = async () => {
    if (!rescheduleModalAppt) return;
    if (scheduleMode === 'bookVisit') return submitBookVisit();
    if (!rescheduleDate) {
      toast.error('Please select a new appointment date');
      return;
    }
    const ok = await handleStatusChange(rescheduleModalAppt._id, 'rescheduled', {
      date: rescheduleDate,
      time: rescheduleTime,
      adminNote: rescheduleNote,
    });
    if (ok) setRescheduleModalAppt(null);
  };

  const openCancelModal = (appt: Appointment) => {
    setCancelModalAppt(appt);
    setCancelReason('Patient unable to arrange treatment fees / budget');
    setCancelCustomNote('');
  };

  const submitCancel = async () => {
    if (!cancelModalAppt) return;
    const finalNote = cancelCustomNote
      ? `${cancelReason} - ${cancelCustomNote}`
      : cancelReason;
    const ok = await handleStatusChange(cancelModalAppt._id, 'cancelled', {
      adminNote: finalNote,
    });
    if (ok) setCancelModalAppt(null);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this appointment? This cannot be undone.')) return;
    try {
      await appointmentsAPI.delete(id);
    } catch (err: any) {
      // A 404 means it is already gone; anything else means it is still there.
      if (err?.response?.status !== 404) {
        toast.error(err?.response?.data?.message || 'Could not delete the booking. Please check the connection and try again.', { duration: 6000 });
        return;
      }
    }
    setAppointments((prev) => prev.filter((a) => a._id !== id));
    if (selectedAppt?._id === id) setSelectedAppt(null);
    toast.success('Booking deleted.');
  };

  const q = search.toLowerCase();
  const matchesSearch = (a: Appointment) =>
    a.patientName?.toLowerCase().includes(q) ||
    a.phone?.includes(search) ||
    a.serviceName?.toLowerCase().includes(q) ||
    a.email?.toLowerCase().includes(q);

  const filtered = appointments.filter(
    (a) =>
      (activeTab === 'all' || bookingTypeOf(a) === activeTab) &&
      (!filterStatus || a.status === filterStatus) &&
      matchesSearch(a)
  );

  // Tab counts + "needs attention" counts (new requests / pending bookings)
  const countOf = (t: BookingType) => appointments.filter((a) => bookingTypeOf(a) === t).length;
  const attentionOf = (t: BookingType) =>
    appointments.filter((a) => bookingTypeOf(a) === t && a.status === (t === 'consultation' ? 'new' : 'pending')).length;

  // Status filter options follow the active tab's flow
  const statusOptions: { type: BookingType; statuses: string[] }[] =
    activeTab === 'all'
      ? [
          { type: 'appointment', statuses: Object.keys(STATUS_FLOWS.appointment) },
          { type: 'consultation', statuses: Object.keys(STATUS_FLOWS.consultation) },
        ]
      : [{ type: activeTab, statuses: Object.keys(STATUS_FLOWS[activeTab]) }];

  const switchTab = (tab: TabKey) => {
    setActiveTab(tab);
    // A status from the other flow would hide everything — reset it.
    if (tab !== 'all' && filterStatus && !(filterStatus in STATUS_FLOWS[tab])) setFilterStatus('');
  };

  return (
    <AdminLayout>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--gray-800)' }}>Bookings &amp; Appointments</h1>
            <p style={{ color: 'var(--gray-500)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
              Clinic appointments and online consultation requests, each with its own status flow
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {lastUpdated && (
              <span style={{ fontSize: '0.78rem', color: 'var(--gray-500)' }}>Last updated {lastUpdated}</span>
            )}

            <button
              onClick={() => fetchData(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.4rem 0.8rem',
                borderRadius: '8px',
                border: '1px solid var(--gray-300)',
                background: 'white',
                color: 'var(--gray-700)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <RefreshCw size={14} className={loading ? 'spin' : ''} />
              Refresh
            </button>
          </div>
        </div>

        {loadError && (
          <LoadErrorBanner
            message={loadError}
            onRetry={() => fetchData(true)}
            retrying={loading}
            lastLoaded={appointments.length ? lastUpdated : undefined}
          />
        )}
        <EmailHealthBanner />

        {/* Type tabs */}
        <div className="booking-tabs" role="tablist" aria-label="Booking type">
          {([
            { key: 'all', label: 'All Bookings', count: appointments.length, attention: attentionOf('appointment') + attentionOf('consultation') },
            { key: 'appointment', label: 'Clinic Appointments', count: countOf('appointment'), attention: attentionOf('appointment'), icon: <Stethoscope size={15} /> },
            { key: 'consultation', label: 'Online Consultations', count: countOf('consultation'), attention: attentionOf('consultation'), icon: <Monitor size={15} /> },
          ] as { key: TabKey; label: string; count: number; attention: number; icon?: React.ReactNode }[]).map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              className={`booking-tab ${activeTab === tab.key ? 'is-active' : ''}`}
              onClick={() => switchTab(tab.key)}
            >
              {tab.icon}
              <span>{tab.label}</span>
              <span className="booking-tab__count">{tab.count}</span>
              {tab.attention > 0 && (
                <span className="booking-tab__new" title={tab.key === 'consultation' ? 'New requests' : tab.key === 'appointment' ? 'Pending review' : 'Need attention'}>
                  {tab.attention} new
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              background: 'white',
              border: '1.5px solid var(--gray-200)',
              borderRadius: 8,
              padding: '0.5rem 1rem',
              flex: 1,
              minWidth: 200,
            }}
          >
            <Search size={16} style={{ color: 'var(--gray-400)' }} />
            <input
              type="text"
              placeholder="Search by name, phone, email,treatment..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ border: 'none', outline: 'none', fontSize: '0.875rem', flex: 1 }}
            />
          </div>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            style={{
              padding: '0.5rem 1rem',
              border: '1.5px solid var(--gray-200)',
              borderRadius: 8,
              fontSize: '0.875rem',
              outline: 'none',
              background: 'white',
              minWidth: 160,
            }}
          >
            <option value="">All Statuses</option>
            {statusOptions.map((group) =>
              statusOptions.length > 1 ? (
                <optgroup key={group.type} label={group.type === 'consultation' ? 'Online Consultations' : 'Clinic Appointments'}>
                  {group.statuses.map((s) => <option key={s} value={s}>{STATUS_LABELS[s] || s}</option>)}
                </optgroup>
              ) : (
                group.statuses.map((s) => <option key={s} value={s}>{STATUS_LABELS[s] || s}</option>)
              )
            )}
          </select>
        </div>

        {/* Table */}
        <div
          style={{
            background: 'white',
            border: '1.5px solid var(--gray-200)',
            borderRadius: 'var(--radius-lg)',
            overflow: 'hidden',
            boxShadow: '0 4px 12px rgba(0,0,0,0.03)',
          }}
        >
          {loading && appointments.length === 0 ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--gray-400)' }}>
              Loading appointments...
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--gray-400)' }}>
              No appointments found.
            </div>
          ) : (
            <>
              <div className="desktop-table-container desktop-table-container--wide">
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                <thead>
                  <tr style={{ background: 'var(--gray-50)', borderBottom: '1px solid var(--gray-200)' }}>
                    {['Patient', 'Contact', 'Treatment / Concern', 'Dental Photos / Files', 'Doctor', 'Date & Time', 'Status', 'Actions'].map((h) => (
                      <th
                        key={h}
                        style={{
                          padding: '0.75rem 1rem',
                          textAlign: 'left',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: 'var(--gray-500)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((appt) => {
                    const atts = parseAttachments(appt.attachments);
                    const firstImg = atts.find(isImageFile);

                    return (
                      <tr key={appt._id} style={{ borderBottom: '1px solid var(--gray-100)' }}>
                        <td style={{ padding: '0.875rem 1rem' }}>
                          <div style={{ fontWeight: 600, color: 'var(--gray-800)', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>{appt.patientName} <TypeBadge type={bookingTypeOf(appt)} /></div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--gray-500)' }}>
                            {new Date(appt.createdAt).toLocaleDateString()}
                          </div>
                        </td>
                        <td style={{ padding: '0.875rem 1rem', color: 'var(--gray-600)' }}>
                          <div>{appt.phone}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--gray-400)', overflowWrap: 'anywhere', maxWidth: '240px' }}>{appt.email}</div>
                        </td>
                        <td style={{ padding: '0.875rem 1rem', color: 'var(--gray-600)' }}>
                          <div style={{ fontWeight: 600, color: 'var(--gray-700)' }}>{appt.serviceName || 'Consultation'}</div>
                          {appt.message && (
                            <div
                              onClick={() => setSelectedAppt(appt)}
                              style={{
                                fontSize: '0.75rem',
                                color: '#6b21a8',
                                background: '#faf5ff',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                marginTop: '4px',
                                cursor: 'pointer',
                                display: 'inline-block',
                                maxWidth: '200px',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                              title="Click to view full dental concern"
                            >
                              "{appt.message}"
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '0.875rem 1rem' }}>
                          {atts.length > 0 ? (
                            <button
                              onClick={() => setSelectedAppt(appt)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '0.35rem 0.65rem',
                                borderRadius: '8px',
                                background: '#eff6ff',
                                border: '1.5px solid #bfdbfe',
                                color: '#1d4ed8',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                              }}
                              title="Click to view patient uploaded dental photos & X-rays"
                            >
                              {firstImg ? (
                                <img
                                  src={firstImg.url}
                                  alt="Thumb"
                                  style={{ width: '22px', height: '22px', borderRadius: '4px', objectFit: 'cover' }}
                                />
                              ) : (
                                <ImageIcon size={15} color="#2563eb" />
                              )}
                              <span>{atts.length} {atts.length === 1 ? 'Photo / File' : 'Photos / Files'}</span>
                            </button>
                          ) : (
                            <span style={{ color: '#9ca3af', fontSize: '0.8rem' }}>—</span>
                          )}
                        </td>
                        <td style={{ padding: '0.875rem 1rem', color: 'var(--gray-600)' }}>
                          {appt.doctorName || 'Any Specialist'}
                        </td>
                        <td style={{ padding: '0.875rem 1rem', color: 'var(--gray-600)', whiteSpace: 'nowrap' }}>
                          {bookingTypeOf(appt) === 'consultation' ? 'Received' : new Date(appt.appointmentDate).toLocaleDateString()}
                          <br />
                          <span style={{ fontSize: '0.75rem', color: 'var(--gray-400)' }}>{bookingTypeOf(appt) === 'consultation' ? new Date(appt.createdAt).toLocaleDateString() : appt.appointmentTime}</span>
                        </td>
                        <td style={{ padding: '0.875rem 1rem' }}>
                          <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                            <select
                              value={appt.status}
                              disabled={updatingStatusId === appt._id}
                              onChange={(e) => requestStatusChange(appt, e.target.value)}
                              className={`badge ${STATUS_STYLE[appt.status]}`}
                              style={{
                                border: 'none',
                                cursor: updatingStatusId === appt._id ? 'wait' : 'pointer',
                                appearance: 'none',
                                paddingRight: '1.5rem',
                                fontWeight: 700,
                                opacity: updatingStatusId === appt._id ? 0.7 : 1,
                              }}
                              title={`Current: ${STATUS_LABELS[appt.status] || appt.status}`}
                            >
                              <option value={appt.status} disabled>
                                {STATUS_LABELS[appt.status] || appt.status} (Current)
                              </option>
                              {(ALLOWED_STATUS_TRANSITIONS[appt.status] || []).map((s) => (
                                <option key={s} value={s}>
                                  &rarr; {STATUS_ACTION_LABELS[s] || s}
                                </option>
                              ))}
                            </select>
                            <ChevronDown size={12} style={{ position: 'absolute', right: 4, pointerEvents: 'none' }} />
                          </div>
                        </td>
                        <td style={{ padding: '0.875rem 1rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <button
                              onClick={() => setSelectedAppt(appt)}
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: 6,
                                background: '#e0f2fe',
                                border: 'none',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#0284c7',
                              }}
                              title="View Details, Dental Concern & Uploaded Photos"
                            >
                              <Eye size={15} />
                            </button>
                            <button
                              onClick={() => handleDelete(appt._id)}
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: 6,
                                background: '#fee2e2',
                                border: 'none',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#ef4444',
                              }}
                              title="Delete appointment"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

              {/* Mobile Card View (Zero Horizontal Scroll!) */}
              <div className="mobile-cards-container mobile-cards-container--wide">
                {filtered.map((appt) => {
                  const atts = parseAttachments(appt.attachments);
                  const firstImg = atts.find(isImageFile);

                  return (
                    <div key={appt._id} className="admin-mobile-card">
                      {/* Header: Name, Created Date & Status Dropdown */}
                      <div className="admin-mobile-card__header">
                        <div>
                          <div className="admin-mobile-card__patient-name" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>{appt.patientName} <TypeBadge type={bookingTypeOf(appt)} /></div>
                          <div className="admin-mobile-card__date-small">
                            Booked on {new Date(appt.createdAt).toLocaleDateString()}
                          </div>
                        </div>

                        <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                          <select
                            value={appt.status}
                            disabled={updatingStatusId === appt._id}
                            onChange={(e) => requestStatusChange(appt, e.target.value)}
                            className={`badge ${STATUS_STYLE[appt.status]}`}
                            style={{
                              border: 'none',
                              cursor: updatingStatusId === appt._id ? 'wait' : 'pointer',
                              appearance: 'none',
                              paddingRight: '1.4rem',
                              fontWeight: 700,
                              fontSize: '0.75rem',
                            }}
                          >
                            <option value={appt.status} disabled>
                              {STATUS_LABELS[appt.status] || appt.status}
                            </option>
                            {(ALLOWED_STATUS_TRANSITIONS[appt.status] || []).map((s) => (
                              <option key={s} value={s}>
                                &rarr; {STATUS_ACTION_LABELS[s] || s}
                              </option>
                            ))}
                          </select>
                          <ChevronDown size={11} style={{ position: 'absolute', right: 4, pointerEvents: 'none' }} />
                        </div>
                      </div>

                      {/* Preferred Date & Time */}
                      <div className="admin-mobile-card__row">
                        <Clock size={14} color="#6b7280" />
                        <span style={{ fontSize: '0.82rem', color: '#475569' }}>
                          <strong>{new Date(appt.appointmentDate).toLocaleDateString()}</strong> at {appt.appointmentTime}
                        </span>
                      </div>

                      {/* Treatment & Doctor */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '0.82rem' }}>
                        <div>
                          <span style={{ color: '#64748b' }}>Treatment: </span>
                          <strong style={{ color: '#1e293b' }}>{appt.serviceName || 'General Consultation'}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b' }}>Doctor: </span>
                          <span style={{ color: '#334155', fontWeight: 600 }}>{appt.doctorName || 'Any Specialist'}</span>
                        </div>
                      </div>

                      {/* Contact Chips */}
                      <div className="admin-mobile-card__contact-chips">
                        <a href={`tel:${appt.phone}`} className="admin-mobile-card__contact-chip">
                          <Phone size={12} color="#059669" />
                          <span>{appt.phone}</span>
                        </a>
                        {appt.email && (
                          <a href={`mailto:${appt.email}`} className="admin-mobile-card__contact-chip">
                            <Mail size={12} color="#2563eb" />
                            <span>{appt.email}</span>
                          </a>
                        )}
                      </div>

                      {/* Dental Concern Snippet if any */}
                      {appt.message && (
                        <div
                          className="admin-mobile-card__concern-box"
                          onClick={() => setSelectedAppt(appt)}
                          title="Tap to read full dental concern"
                        >
                          <strong>Dental Concern:</strong> &ldquo;{appt.message}&rdquo;
                        </div>
                      )}

                      {/* Card Footer: Photos Count & Action Buttons */}
                      <div className="admin-mobile-card__footer">
                        {atts.length > 0 ? (
                          <button
                            onClick={() => setSelectedAppt(appt)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '0.35rem 0.65rem',
                              borderRadius: '8px',
                              background: '#eff6ff',
                              border: '1px solid #bfdbfe',
                              color: '#1d4ed8',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {firstImg ? (
                              <img
                                src={firstImg.url}
                                alt="Thumb"
                                style={{ width: '18px', height: '18px', borderRadius: '4px', objectFit: 'cover' }}
                              />
                            ) : (
                              <ImageIcon size={14} color="#2563eb" />
                            )}
                            <span>{atts.length} {atts.length === 1 ? 'File' : 'Files'}</span>
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>No attachments</span>
                        )}

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <button
                            onClick={() => setSelectedAppt(appt)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '0.4rem 0.75rem',
                              borderRadius: '8px',
                              background: '#451271',
                              color: '#ffffff',
                              border: 'none',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            <Eye size={13} />
                            <span>View Details</span>
                          </button>

                          <button
                            onClick={() => handleDelete(appt._id)}
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: '8px',
                              background: '#fee2e2',
                              color: '#ef4444',
                              border: 'none',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                            }}
                            title="Delete appointment"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Patient Details & Uploaded Dental Photos Modal */}
      {selectedAppt && (
        <div className="modal-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
          }}
          onClick={() => setSelectedAppt(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              width: '100%',
              maxWidth: '680px',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              padding: '2rem',
              position: 'relative',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
              <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: '0.4rem' }}>
                  <TypeBadge type={bookingTypeOf(selectedAppt)} />
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '0.2rem 0.6rem', borderRadius: '50px', background: '#e0e7ff', color: '#4338ca', fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                  {selectedAppt.serviceName || 'Consultation'}
                </div>
                </div>
                <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                  {selectedAppt.patientName}
                </h2>
                <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                  Submitted on {new Date(selectedAppt.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                onClick={() => setSelectedAppt(null)}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  background: '#f1f5f9',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#64748b',
                }}
                title="Close"
              >
                <X size={20} />
              </button>
            </div>

            {/* Contact info grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))', gap: '1rem', background: '#f8fafc', padding: '1rem', borderRadius: '12px', marginBottom: '1.5rem', border: '1px solid #e2e8f0' }}>
              <div style={{ minWidth: 0 }}>
                <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600, display: 'block' }}>Phone / WhatsApp</span>
                <a
                  href={`https://wa.me/${selectedAppt.phone.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0284c7', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px', marginTop: '2px', maxWidth: '100%', overflowWrap: 'anywhere' }}
                >
                  <Phone size={14} style={{ flexShrink: 0 }} /> <span style={{ minWidth: 0 }}>{selectedAppt.phone} ↗</span>
                </a>
              </div>
              <div style={{ minWidth: 0 }}>
                <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600, display: 'block' }}>Email Address</span>
                <a
                  href={`mailto:${selectedAppt.email}`}
                  style={{ fontSize: '0.9rem', fontWeight: 600, color: '#334155', textDecoration: 'none', display: 'inline-flex', alignItems: 'flex-start', gap: '6px', marginTop: '2px', maxWidth: '100%', overflowWrap: 'anywhere' }}
                >
                  <Mail size={14} style={{ flexShrink: 0, marginTop: '3px' }} /> <span style={{ minWidth: 0 }}>{selectedAppt.email}</span>
                </a>
                <button
                  type="button"
                  onClick={() => resendEmail(selectedAppt)}
                  title="Send the patient the email for the current status again"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '6px', padding: '3px 10px', borderRadius: '999px', border: '1px solid #ddd6fe', background: '#f5f3ff', color: '#6d28d9', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  <Send size={12} /> Resend email
                </button>
              </div>
              <div style={{ minWidth: 0 }}>
                <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600, display: 'block' }}>Preferred Date / Slot</span>
                <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#334155', display: 'block', marginTop: '2px' }}>
                  {new Date(selectedAppt.appointmentDate).toLocaleDateString()} ({selectedAppt.appointmentTime})
                </span>
              </div>
            </div>

            {/* Sequential Status Order Pipeline & Actions */}
            <div style={{ background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: '14px', padding: '1.25rem', marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 800, color: '#1e293b', margin: 0 }}>
                  {bookingTypeOf(selectedAppt) === 'consultation' ? 'Consultation Status' : 'Appointment Status'}
                </h3>
                <span style={{ fontSize: '0.75rem', color: '#64748b', minWidth: 0, overflowWrap: 'anywhere' }}>
                  Status change automatically sends notification email to {selectedAppt.email}
                </span>
              </div>

              {/* Visual Stepper without scrollbar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
                {(() => {
                  const STEP_ICONS: Record<string, typeof Clock> = {
                    pending: Clock, rescheduled: Calendar, confirmed: CheckCircle2, completed: Check,
                    new: Clock, under_review: ClipboardList, plan_sent: Send, booked_visit: CheckCircle2,
                  };
                  return STATUS_PIPELINE[bookingTypeOf(selectedAppt)].map((key, i) => ({
                    key,
                    label: `${i + 1}. ${STATUS_LABELS[key] || key}`,
                    icon: STEP_ICONS[key] || Clock,
                  }));
                })().map((step, idx, steps) => {
                  const statusOrder = steps.map((s) => s.key);
                  const currentIdx = statusOrder.indexOf(selectedAppt.status);
                  const isCurrent = selectedAppt.status === step.key;
                  const isPast = currentIdx !== -1 && idx < currentIdx;
                  const StepIcon = step.icon;

                  return (
                    <React.Fragment key={step.key}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '0.45rem 0.85rem',
                          borderRadius: '8px',
                          fontSize: '0.8rem',
                          fontWeight: isCurrent ? 800 : 600,
                          background: isCurrent ? '#451271' : isPast ? '#dcfce7' : '#f1f5f9',
                          color: isCurrent ? '#ffffff' : isPast ? '#15803d' : '#94a3b8',
                          border: isCurrent ? '1.5px solid #24E0E1' : isPast ? '1px solid #86efac' : '1px solid #e2e8f0',
                        }}
                      >
                        <StepIcon size={14} />
                        <span>{step.label}</span>
                      </div>
                      {idx < steps.length - 1 && (
                        <div style={{ height: '2px', width: '16px', background: isPast ? '#22c55e' : '#cbd5e1', flexShrink: 0 }} />
                      )}
                    </React.Fragment>
                  );
                })}

                {(selectedAppt.status === 'cancelled' || selectedAppt.status === 'closed') && (
                  <div style={{ padding: '0.45rem 0.85rem', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 800, background: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <AlertCircle size={14} />
                    <span>{selectedAppt.status === 'closed' ? 'Consultation Closed' : 'Cancelled Booking'}</span>
                  </div>
                )}
              </div>

              {/* Action Buttons (Short, clear & intuitive) */}
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                {(ALLOWED_STATUS_TRANSITIONS[selectedAppt.status] || []).map((nextStep) => {
                  if (nextStep === 'rescheduled') {
                    return (
                      <button
                        key={nextStep}
                        disabled={updatingStatusId === selectedAppt._id}
                        onClick={() => openRescheduleModal(selectedAppt)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '0.6rem 1.15rem',
                          borderRadius: '8px',
                          fontSize: '0.85rem',
                          fontWeight: 700,
                          cursor: updatingStatusId === selectedAppt._id ? 'wait' : 'pointer',
                          border: 'none',
                          background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
                          color: '#ffffff',
                          boxShadow: '0 2px 6px rgba(217, 119, 6, 0.25)',
                        }}
                        title="Pick new date & time slot for patient"
                      >
                        <Calendar size={15} />
                        <span>Reschedule</span>
                      </button>
                    );
                  }

                  if (nextStep === 'confirmed') {
                    return (
                      <button
                        key={nextStep}
                        disabled={updatingStatusId === selectedAppt._id}
                        onClick={() => handleStatusChange(selectedAppt._id, 'confirmed')}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '0.6rem 1.15rem',
                          borderRadius: '8px',
                          fontSize: '0.85rem',
                          fontWeight: 700,
                          cursor: updatingStatusId === selectedAppt._id ? 'wait' : 'pointer',
                          border: 'none',
                          background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                          color: '#ffffff',
                          boxShadow: '0 2px 6px rgba(5, 150, 105, 0.25)',
                        }}
                        title="Confirm appointment and email patient"
                      >
                        <CheckCircle2 size={15} />
                        <span>Confirm</span>
                      </button>
                    );
                  }

                  if (nextStep === 'completed') {
                    return (
                      <button
                        key={nextStep}
                        disabled={updatingStatusId === selectedAppt._id}
                        onClick={() => handleStatusChange(selectedAppt._id, 'completed')}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '0.6rem 1.15rem',
                          borderRadius: '8px',
                          fontSize: '0.85rem',
                          fontWeight: 700,
                          cursor: updatingStatusId === selectedAppt._id ? 'wait' : 'pointer',
                          border: 'none',
                          background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                          color: '#ffffff',
                          boxShadow: '0 2px 6px rgba(37, 99, 235, 0.25)',
                        }}
                        title="Mark dental treatment complete"
                      >
                        <Check size={15} />
                        <span>Complete Care</span>
                      </button>
                    );
                  }

                  if (nextStep === 'cancelled') {
                    return (
                      <button
                        key={nextStep}
                        disabled={updatingStatusId === selectedAppt._id}
                        onClick={() => openCancelModal(selectedAppt)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '0.6rem 1.15rem',
                          borderRadius: '8px',
                          fontSize: '0.85rem',
                          fontWeight: 700,
                          cursor: updatingStatusId === selectedAppt._id ? 'wait' : 'pointer',
                          border: 'none',
                          background: '#ef4444',
                          color: '#ffffff',
                          boxShadow: '0 2px 6px rgba(239, 68, 68, 0.25)',
                        }}
                        title="Cancel booking with reason (e.g. fee/budget issue)"
                      >
                        <X size={15} />
                        <span>Cancel</span>
                      </button>
                    );
                  }

                  if (nextStep === 'pending') {
                    return (
                      <button
                        key={nextStep}
                        disabled={updatingStatusId === selectedAppt._id}
                        onClick={() => handleStatusChange(selectedAppt._id, 'pending')}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '0.6rem 1.15rem',
                          borderRadius: '8px',
                          fontSize: '0.85rem',
                          fontWeight: 700,
                          cursor: updatingStatusId === selectedAppt._id ? 'wait' : 'pointer',
                          border: 'none',
                          background: 'linear-gradient(135deg, #4b5563 0%, #374151 100%)',
                          color: '#ffffff',
                        }}
                        title="Re-open cancelled booking back to Pending"
                      >
                        <RefreshCw size={14} />
                        <span>Re-open</span>
                      </button>
                    );
                  }

                  // Online consultation steps
                  const CONSULT_ACTIONS: Record<string, { bg: string; icon: React.ReactNode; title: string }> = {
                    under_review: { bg: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)', icon: <ClipboardList size={15} />, title: 'Start reviewing the photos & details (patient is emailed)' },
                    plan_sent: { bg: 'linear-gradient(135deg, #059669 0%, #047857 100%)', icon: <Send size={15} />, title: 'Write and email the treatment plan & cost estimate' },
                    booked_visit: { bg: 'linear-gradient(135deg, #451271 0%, #350d58 100%)', icon: <Calendar size={15} />, title: 'Book the clinic visit — creates a confirmed Clinic Appointment' },
                    closed: { bg: 'linear-gradient(135deg, #64748b 0%, #475569 100%)', icon: <Archive size={15} />, title: 'Close this consultation (no reply / not interested)' },
                    new: { bg: 'linear-gradient(135deg, #4b5563 0%, #374151 100%)', icon: <RefreshCw size={14} />, title: 'Re-open this consultation' },
                  };
                  const action = CONSULT_ACTIONS[nextStep];
                  if (!action) return null;
                  return (
                    <button
                      key={nextStep}
                      disabled={updatingStatusId === selectedAppt._id}
                      onClick={() => requestStatusChange(selectedAppt, nextStep)}
                      title={action.title}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '0.6rem 1.15rem',
                        borderRadius: '8px',
                        fontSize: '0.85rem',
                        fontWeight: 700,
                        cursor: updatingStatusId === selectedAppt._id ? 'wait' : 'pointer',
                        border: 'none',
                        background: action.bg,
                        color: '#ffffff',
                      }}
                    >
                      {action.icon}
                      <span>{STATUS_ACTION_LABELS[nextStep]}</span>
                    </button>
                  );
                })}
                {selectedAppt.status === 'booked_visit' && selectedAppt.linkedAppointmentId && (
                  <span style={{ fontSize: '0.8rem', color: '#047857', fontWeight: 600 }}>
                    ✔ Clinic visit booked — see Clinic Appointments (booking #{selectedAppt.linkedAppointmentId})
                  </span>
                )}
              </div>
            </div>

            {/* Dental Concern Section */}
            <div style={{ marginBottom: '1.75rem' }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#1e293b', marginBottom: '0.6rem' }}>
                Dental Concern / Issue Description
              </h3>
              <div style={{ background: '#fdf4ff', border: '1.5px solid #f0abfc', borderRadius: '12px', padding: '1rem 1.25rem', color: '#4a044e', fontSize: '0.9rem', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {selectedAppt.message ? selectedAppt.message : <em style={{ color: '#a21caf' }}>No message provided by patient.</em>}
              </div>
            </div>

            {/* Uploaded Photos & Documents Section */}
            <div>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#1e293b', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ImageIcon size={18} color="#2563eb" />
                <span>Uploaded Dental Photos & Documents ({parseAttachments(selectedAppt.attachments).length})</span>
              </h3>

              {parseAttachments(selectedAppt.attachments).length === 0 ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', background: '#f8fafc', borderRadius: '12px', border: '1px dashed #cbd5e1', color: '#64748b', fontSize: '0.85rem' }}>
                  Patient did not upload any photos or documents with this request.
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(180px, 100%), 1fr))', gap: '1rem' }}>
                  {parseAttachments(selectedAppt.attachments).map((att, idx) => {
                    const isImg = isImageFile(att);
                    return (
                      <div
                        key={idx}
                        style={{
                          borderRadius: '12px',
                          border: '1.5px solid #e2e8f0',
                          overflow: 'hidden',
                          background: '#ffffff',
                          boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                      >
                        {isImg ? (
                          <div
                            style={{
                              position: 'relative',
                              height: '140px',
                              background: '#0f172a',
                              cursor: 'pointer',
                              overflow: 'hidden',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                            onClick={() => setLightboxImg({ url: att.url, name: att.name })}
                            title="Click to view full size image"
                          >
                            <img
                              src={att.url}
                              alt={att.name}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                            <span
                              style={{
                                position: 'absolute',
                                bottom: 6,
                                right: 6,
                                background: 'rgba(0,0,0,0.7)',
                                color: 'white',
                                fontSize: '0.7rem',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '3px',
                              }}
                            >
                              <Eye size={10} /> View
                            </span>
                          </div>
                        ) : (
                          <div
                            style={{
                              height: '140px',
                              background: '#f1f5f9',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '8px',
                              color: '#475569',
                            }}
                          >
                            <FileText size={36} color="#64748b" />
                            <span style={{ fontSize: '0.75rem', fontWeight: 600, padding: '0 8px', textAlign: 'center', wordBreak: 'break-all' }}>
                              {att.name}
                            </span>
                          </div>
                        )}

                        <div style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <span
                            style={{
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              color: '#1e293b',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                            title={att.name}
                          >
                            {att.name}
                          </span>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <a
                              href={att.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                flex: 1,
                                padding: '0.4rem',
                                borderRadius: '6px',
                                background: '#eff6ff',
                                border: '1px solid #bfdbfe',
                                color: '#1d4ed8',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                textDecoration: 'none',
                                textAlign: 'center',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '4px',
                              }}
                            >
                              <ExternalLink size={12} /> Open
                            </a>
                            <button
                              onClick={(e) => handleDownload(att.url, att.name, e)}
                              style={{
                                padding: '0.4rem 0.6rem',
                                borderRadius: '6px',
                                background: '#f1f5f9',
                                border: '1px solid #cbd5e1',
                                color: '#334155',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                              title="Download file"
                            >
                              <Download size={13} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reschedule Interactive Modal */}
      {rescheduleModalAppt && (
        <div className="modal-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2100,
            padding: '1rem',
          }}
          onClick={() => setRescheduleModalAppt(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '500px',
              boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
              overflow: 'hidden',
              border: '1px solid #e2e8f0',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div style={{ background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)', padding: '1.2rem 1.5rem', color: '#ffffff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Calendar size={20} />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>{scheduleMode === 'bookVisit' ? 'Book Clinic Visit' : 'Reschedule Appointment'}</h3>
                  <span style={{ fontSize: '0.78rem', opacity: 0.9 }}>{scheduleMode === 'bookVisit' ? 'Creates a confirmed clinic appointment from this consultation' : 'Pick new date & time slot for doctor availability'}</span>
                </div>
              </div>
              <button
                onClick={() => setRescheduleModalAppt(null)}
                style={{ background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: '50%', width: 30, height: 30, color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              <div style={{ background: '#fef3c7', border: '1px solid #fde68a', borderRadius: '10px', padding: '0.75rem 1rem', fontSize: '0.85rem', color: '#92400e' }}>
                <div><strong>Patient:</strong> {rescheduleModalAppt.patientName} &bull; {rescheduleModalAppt.phone}</div>
                {scheduleMode === 'reschedule' && (
                  <div style={{ marginTop: '2px', fontSize: '0.8rem' }}><strong>Currently Booked:</strong> {new Date(rescheduleModalAppt.appointmentDate).toLocaleDateString()} ({rescheduleModalAppt.appointmentTime})</div>
                )}
              </div>

              {/* Date */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                  {scheduleMode === 'bookVisit' ? 'Visit Date' : 'Select New Date'} <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="date"
                  min={new Date().toISOString().split('T')[0]}
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.9rem', outline: 'none' }}
                />
              </div>

              {/* Time */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                  {scheduleMode === 'bookVisit' ? 'Visit Time' : 'Select New Time Slot'} <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <select
                  value={rescheduleTime}
                  onChange={(e) => setRescheduleTime(e.target.value)}
                  style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.9rem', outline: 'none', background: '#fff' }}
                >
                  {CLINIC_TIME_SLOTS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>

              {/* Note / Reason */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                  {scheduleMode === 'bookVisit' ? 'Note for the patient (optional, included in email)' : 'Reason (Included in patient email)'}
                </label>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '6px' }}>
                  {(scheduleMode === 'bookVisit'
                    ? ['Please bring your passport & previous X-rays', 'Our team will contact you about airport pickup']
                    : ['Doctor unavailable on requested date', 'Clinic schedule full', 'Patient requested date change']
                  ).map((quick) => (
                    <button
                      key={quick}
                      type="button"
                      onClick={() => setRescheduleNote(quick)}
                      style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '5px', background: '#f1f5f9', border: '1px solid #cbd5e1', color: '#475569', cursor: 'pointer' }}
                    >
                      {quick}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={rescheduleNote}
                  onChange={(e) => setRescheduleNote(e.target.value)}
                  placeholder="e.g. Doctor is unavailable, rescheduled to new slot"
                  style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
                />
              </div>

              {/* Buttons */}
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setRescheduleModalAppt(null)}
                  style={{ padding: '0.55rem 1.15rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', fontWeight: 600, cursor: 'pointer', fontSize: '0.85rem' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={updatingStatusId === rescheduleModalAppt._id}
                  onClick={submitReschedule}
                  style={{ padding: '0.55rem 1.35rem', borderRadius: '8px', border: 'none', background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)', color: '#ffffff', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}
                >
                  <Calendar size={14} />
                  <span>{scheduleMode === 'bookVisit' ? 'Book & Confirm Visit' : 'Confirm Reschedule'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Consultation note dialog: "Send Plan" (treatment plan) or "Close" (reason) */}
      {noteModal && (
        <div className="modal-overlay"
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2100, padding: '1rem' }}
          onClick={() => setNoteModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={noteModal.status === 'plan_sent' ? 'Send treatment plan' : 'Close consultation'}
            style={{ background: '#ffffff', borderRadius: '16px', width: '100%', maxWidth: '540px', boxShadow: '0 20px 40px rgba(0,0,0,0.2)', overflow: 'hidden', border: '1px solid #e2e8f0' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                background: noteModal.status === 'plan_sent' ? 'linear-gradient(135deg, #059669 0%, #047857 100%)' : 'linear-gradient(135deg, #64748b 0%, #475569 100%)',
                padding: '1.2rem 1.5rem',
                color: '#ffffff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {noteModal.status === 'plan_sent' ? <Send size={20} /> : <Archive size={20} />}
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                    {noteModal.status === 'plan_sent' ? 'Send Treatment Plan' : 'Close Consultation'}
                  </h3>
                  <span style={{ fontSize: '0.78rem', opacity: 0.9 }}>
                    {noteModal.status === 'plan_sent' ? 'This text is emailed to the patient' : 'The patient is emailed that the request is closed'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNoteModal(null)}
                aria-label="Close dialog"
                style={{ background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: '50%', width: 30, height: 30, color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '0.75rem 1rem', fontSize: '0.85rem', color: '#334155', overflowWrap: 'anywhere' }}>
                <strong>Patient:</strong> {noteModal.appt.patientName} &bull; {noteModal.appt.email}
              </div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.82rem', fontWeight: 700, color: '#334155' }}>
                {noteModal.status === 'plan_sent' ? (
                  <>Treatment plan &amp; estimated cost <span style={{ fontWeight: 500, color: '#64748b' }}>Recommended treatment, number of visits, stay duration and cost estimate.</span></>
                ) : (
                  'Reason'
                )}
                <textarea
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  rows={noteModal.status === 'plan_sent' ? 7 : 3}
                  maxLength={2000}
                  placeholder={noteModal.status === 'plan_sent' ? 'e.g. 2 dental implants (lower molars) + crowns. 2 visits, 6 days apart. Estimated cost: ₹85,000 – ₹95,000.' : ''}
                  style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.9rem', fontWeight: 400, outline: 'none', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 }}
                />
              </label>
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setNoteModal(null)}
                  style={{ padding: '0.55rem 1.15rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', fontWeight: 600, cursor: 'pointer', fontSize: '0.85rem' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={updatingStatusId === noteModal.appt._id}
                  onClick={submitNote}
                  style={{
                    padding: '0.55rem 1.35rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: noteModal.status === 'plan_sent' ? 'linear-gradient(135deg, #059669 0%, #047857 100%)' : '#475569',
                    color: '#ffffff',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.85rem',
                  }}
                >
                  {noteModal.status === 'plan_sent' ? <><Send size={14} /> Send Plan to Patient</> : <><Archive size={14} /> Close Consultation</>}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Interactive Modal */}
      {cancelModalAppt && (
        <div className="modal-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2100,
            padding: '1rem',
          }}
          onClick={() => setCancelModalAppt(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '480px',
              boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
              overflow: 'hidden',
              border: '1px solid #e2e8f0',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div style={{ background: '#ef4444', padding: '1.2rem 1.5rem', color: '#ffffff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <AlertCircle size={20} />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>Cancel Booking</h3>
                  <span style={{ fontSize: '0.78rem', opacity: 0.9 }}>Notify patient &amp; record cancellation</span>
                </div>
              </div>
              <button
                onClick={() => setCancelModalAppt(null)}
                style={{ background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: '50%', width: 30, height: 30, color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: '10px', padding: '0.75rem 1rem', fontSize: '0.85rem', color: '#991b1b' }}>
                <div><strong>Patient:</strong> {cancelModalAppt.patientName} &bull; {cancelModalAppt.email}</div>
                <div style={{ marginTop: '2px', fontSize: '0.8rem' }}>Current status &ldquo;{STATUS_LABELS[cancelModalAppt.status] || cancelModalAppt.status}&rdquo; will be changed to &ldquo;Cancelled&rdquo;</div>
              </div>

              {/* Cancellation Reason */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                  Reason for Cancellation
                </label>
                <select
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem', outline: 'none', background: '#fff' }}
                >
                  <option value="Patient unable to arrange treatment fees / budget">💰 Patient unable to arrange treatment fees / budget</option>
                  <option value="Patient requested cancellation">👤 Patient requested cancellation</option>
                  <option value="Travel, visa, or flight tickets delayed / cancelled">✈️ Travel, visa, or flight tickets delayed / cancelled</option>
                  <option value="No response from patient after follow-ups">📵 No response from patient after follow-ups</option>
                  <option value="Doctor or clinic scheduling conflict">⚠️ Doctor or clinic scheduling conflict</option>
                  <option value="Other">Other reason</option>
                </select>
              </div>

              {/* Additional Remarks */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                  Additional Remarks (Optional)
                </label>
                <input
                  type="text"
                  value={cancelCustomNote}
                  onChange={(e) => setCancelCustomNote(e.target.value)}
                  placeholder="e.g. Patient will contact next month when funds are ready"
                  style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
                />
              </div>

              <div style={{ background: '#f8fafc', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px dashed #cbd5e1', fontSize: '0.78rem', color: '#64748b' }}>
                💡 <em>You can re-open this appointment back to &ldquo;Pending&rdquo; anytime if the patient contacts the clinic again.</em>
              </div>

              {/* Buttons */}
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setCancelModalAppt(null)}
                  style={{ padding: '0.55rem 1.15rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', fontWeight: 600, cursor: 'pointer', fontSize: '0.85rem' }}
                >
                  Keep Booking
                </button>
                <button
                  type="button"
                  disabled={updatingStatusId === cancelModalAppt._id}
                  onClick={submitCancel}
                  style={{ padding: '0.55rem 1.35rem', borderRadius: '8px', border: 'none', background: '#ef4444', color: '#ffffff', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}
                >
                  <X size={14} />
                  <span>Confirm Cancel</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Lightbox */}
      {lightboxImg && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.92)',
            backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2000,
            padding: '1.5rem',
          }}
          onClick={() => setLightboxImg(null)}
        >
          <div
            style={{
              position: 'absolute',
              top: 20,
              right: 20,
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <a
              href={lightboxImg.url}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                padding: '0.5rem 1rem',
                borderRadius: '8px',
                background: 'rgba(255,255,255,0.15)',
                color: 'white',
                fontSize: '0.85rem',
                fontWeight: 600,
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <ExternalLink size={15} /> Open New Tab
            </a>
            <button
              onClick={(e) => handleDownload(lightboxImg.url, lightboxImg.name, e)}
              style={{
                padding: '0.5rem 1rem',
                borderRadius: '8px',
                background: '#24e0e1',
                color: '#160427',
                fontSize: '0.85rem',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Download size={15} /> Download
            </button>
            <button
              onClick={() => setLightboxImg(null)}
              style={{
                width: 40,
                height: 40,
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.2)',
                border: 'none',
                color: 'white',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={22} />
            </button>
          </div>

          <div
            style={{
              maxWidth: '90vw',
              maxHeight: '80vh',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxImg.url}
              alt={lightboxImg.name}
              style={{
                maxWidth: '100%',
                maxHeight: '80vh',
                objectFit: 'contain',
                borderRadius: '8px',
                boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)',
              }}
            />
          </div>
          <div style={{ color: 'rgba(255,255,255,0.85)', fontSize: '0.9rem', marginTop: '1rem', textAlign: 'center' }}>
            {lightboxImg.name}
          </div>
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminAppointments;
