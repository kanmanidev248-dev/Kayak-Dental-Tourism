'use client';

import React, { useState, useEffect } from 'react';
import { CheckCircle, Clock, AlertCircle, RefreshCw, User, Phone, Mail, Monitor, Stethoscope, Send } from 'lucide-react';
import Link from 'next/link';
import AdminLayout from '@/components/AdminLayout/AdminLayout';
import { EmailHealthBanner, LoadErrorBanner, loadErrorMessage } from '@/components/AdminLayout/AdminAlerts';
import { appointmentsAPI } from '@/lib/api';
import type { Appointment } from '@/lib/types';
import { STATUS_LABELS, bookingTypeOf } from '@/lib/types';

const AdminDashboard: React.FC = () => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [loadError, setLoadError] = useState<string>('');

  const fetchLiveAppointments = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const res = await appointmentsAPI.getAll({ limit: 500 });
      // The server is the only source of truth: no copies kept in this browser.
      setAppointments(res.data?.data || []);
      setLastUpdated(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
      setLoadError('');
    } catch (err) {
      // Keep the last good numbers on screen and say they couldn't be refreshed.
      setLoadError(loadErrorMessage(err, 'the latest bookings'));
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveAppointments(true);
    // Auto-refresh removed on request: data reloads via the Refresh button or page reload.
  }, []);

  const clinic = appointments.filter(a => bookingTypeOf(a) === 'appointment');
  const online = appointments.filter(a => bookingTypeOf(a) === 'consultation');
  const countStatus = (list: Appointment[], s: string) => list.filter(a => a.status === s).length;

  // Separate counts per booking type, so new online requests are never hidden among clinic bookings.
  const STAT_CARDS = [
    { label: 'Clinic Appointments', count: clinic.length, icon: <Stethoscope size={24} color="#451271" />, bg: '#f5eeff', border: '#b07fd8' },
    { label: 'Pending Review', count: countStatus(clinic, 'pending'), icon: <AlertCircle size={24} color="#b45309" />, bg: '#fef3c7', border: '#fde68a' },
    { label: 'Confirmed Visits', count: countStatus(clinic, 'confirmed'), icon: <CheckCircle size={24} color="#047857" />, bg: '#d1fae5', border: '#a7f3d0' },
    { label: 'Online Consultations', count: online.length, icon: <Monitor size={24} color="#0e7490" />, bg: '#ecfeff', border: '#a5f3fc' },
    { label: 'New Consultation Requests', count: countStatus(online, 'new'), icon: <Clock size={24} color="#b45309" />, bg: '#fef3c7', border: '#fde68a' },
    { label: 'Plans Sent — Awaiting Reply', count: countStatus(online, 'plan_sent'), icon: <Send size={24} color="#1d4ed8" />, bg: '#dbeafe', border: '#bfdbfe' },
  ];

  const PILL_COLORS: Record<string, [string, string]> = {
    confirmed: ['#d1fae5', '#047857'], completed: ['#dbeafe', '#1d4ed8'], rescheduled: ['#fef3c7', '#b45309'], cancelled: ['#fee2e2', '#dc2626'],
    new: ['#fef3c7', '#b45309'], under_review: ['#ffedd5', '#c2410c'], plan_sent: ['#dbeafe', '#1d4ed8'], booked_visit: ['#d1fae5', '#047857'], closed: ['#f1f5f9', '#475569'],
  };
  const pillStyle = (status: string): React.CSSProperties => {
    const [bg, color] = PILL_COLORS[status] || ['#f1f5f9', '#475569'];
    return { background: bg, color };
  };

  return (
    <AdminLayout>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--gray-800)' }}>Dashboard Overview</h1>
            <p style={{ color: 'var(--gray-500)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
              Welcome to Kayal Dental Tourism Admin Portal
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.35rem 0.75rem',
              borderRadius: '50px',
              fontSize: '0.78rem',
              fontWeight: 600,
              background: loadError ? '#fee2e2' : '#dcfce7',
              color: loadError ? '#b91c1c' : '#15803d',
              border: `1px solid ${loadError ? '#fca5a5' : '#86efac'}`
            }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: loadError ? '#ef4444' : '#22c55e', animation: loadError ? undefined : 'pulse 1.5s infinite' }} />
              {loadError ? 'Not up to date' : lastUpdated ? `Updated ${lastUpdated}` : 'Up to date'}
            </span>

            <button
              onClick={() => fetchLiveAppointments(true)}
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
            onRetry={() => fetchLiveAppointments(true)}
            retrying={loading}
            lastLoaded={lastUpdated || undefined}
          />
        )}
        <EmailHealthBanner showWhenOk />

        {/* Stats Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: '1.5rem', marginBottom: '2.5rem' }}>
          {STAT_CARDS.map(card => (
            <div key={card.label} style={{ background: 'white', borderRadius: 16, padding: '1.5rem', border: `1px solid ${card.border}`, boxShadow: '0 4px 12px rgba(0,0,0,0.03)', display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
              <div style={{ width: 54, height: 54, borderRadius: 12, background: card.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {card.icon}
              </div>
              <div>
                <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--gray-900)' }}>{card.count}</div>
                <div style={{ fontSize: '0.85rem', color: 'var(--gray-500)', fontWeight: 500 }}>{card.label}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Live Recent Bookings Table */}
        <div style={{ background: 'white', borderRadius: 16, border: '1px solid var(--gray-200)', boxShadow: '0 4px 16px rgba(0,0,0,0.04)', overflow: 'hidden' }}>
          <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--gray-200)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--gray-800)', margin: 0 }}>Recent Patient Bookings</h3>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--gray-500)' }}>The latest appointment and consultation requests from the website</p>
            </div>
            <Link href="/admin/appointments" style={{ fontSize: '0.85rem', color: '#451271', fontWeight: 600, textDecoration: 'none' }}>
              View All Bookings &rarr;
            </Link>
          </div>

          {appointments.length === 0 ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--gray-400)' }}>
              {loading ? 'Loading appointments...' : 'No appointments yet.'}
            </div>
          ) : (
            <>
              <div className="desktop-table-container">
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--gray-50)', textAlign: 'left', borderBottom: '1px solid var(--gray-200)' }}>
                      <th style={{ padding: '0.85rem 1.25rem', color: 'var(--gray-600)', fontWeight: 600 }}>Patient</th>
                      <th style={{ padding: '0.85rem 1.25rem', color: 'var(--gray-600)', fontWeight: 600 }}>Contact</th>
                      <th style={{ padding: '0.85rem 1.25rem', color: 'var(--gray-600)', fontWeight: 600 }}>Treatments</th>
                      <th style={{ padding: '0.85rem 1.25rem', color: 'var(--gray-600)', fontWeight: 600 }}>Dental Photos</th>
                      <th style={{ padding: '0.85rem 1.25rem', color: 'var(--gray-600)', fontWeight: 600 }}>Date &amp; Time</th>
                      <th style={{ padding: '0.85rem 1.25rem', color: 'var(--gray-600)', fontWeight: 600 }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {appointments.slice(0, 8).map(apt => {
                      let attCount = 0;
                      try {
                        if (apt.attachments) {
                          const parsed = typeof apt.attachments === 'string' ? JSON.parse(apt.attachments) : apt.attachments;
                          if (Array.isArray(parsed)) attCount = parsed.length;
                        }
                      } catch { }

                      return (
                        <tr key={apt._id} style={{ borderBottom: '1px solid var(--gray-100)' }}>
                          <td style={{ padding: '1rem 1.25rem', fontWeight: 600, color: 'var(--gray-800)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              {bookingTypeOf(apt) === 'consultation' ? <Monitor size={15} color="#0e7490" /> : <User size={15} color="#6b7280" />}
                              <span>{apt.patientName}</span>
                            </div>
                          </td>
                          <td style={{ padding: '1rem 1.25rem', color: 'var(--gray-600)' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', fontSize: '0.8rem' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                <Phone size={12} color="#9ca3af" /> {apt.phone}
                              </span>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                <Mail size={12} color="#9ca3af" /> {apt.email}
                              </span>
                            </div>
                          </td>
                          <td style={{ padding: '1rem 1.25rem', color: 'var(--gray-700)', fontWeight: 500 }}>
                            {apt.serviceName || 'General Consultation'}
                          </td>
                          <td style={{ padding: '1rem 1.25rem' }}>
                            {attCount > 0 ? (
                              <Link
                                href="/admin/appointments"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  padding: '0.3rem 0.6rem',
                                  borderRadius: '6px',
                                  background: '#eff6ff',
                                  border: '1px solid #bfdbfe',
                                  color: '#1d4ed8',
                                  fontSize: '0.78rem',
                                  fontWeight: 700,
                                  textDecoration: 'none',
                                }}
                                title="View uploaded photos in Appointments page"
                              >
                                📷 {attCount} {attCount === 1 ? 'Photo' : 'Photos'}
                              </Link>
                            ) : (
                              <span style={{ color: '#9ca3af', fontSize: '0.8rem' }}>—</span>
                            )}
                          </td>
                          <td style={{ padding: '1rem 1.25rem', color: 'var(--gray-600)', fontSize: '0.82rem' }}>
                            <div>{new Date(apt.appointmentDate).toLocaleDateString()}</div>
                            <div style={{ color: 'var(--gray-400)', fontSize: '0.75rem' }}>{apt.appointmentTime}</div>
                          </td>
                          <td style={{ padding: '1rem 1.25rem' }}>
                            <span style={{
                              padding: '0.25rem 0.65rem',
                              borderRadius: '50px',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              ...pillStyle(apt.status),
                            }}>
                              {STATUS_LABELS[apt.status] || apt.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card View (Zero Horizontal Scroll!) */}
              <div className="mobile-cards-container">
                {appointments.slice(0, 8).map((apt) => {
                  let attCount = 0;
                  try {
                    if (apt.attachments) {
                      const parsed = typeof apt.attachments === 'string' ? JSON.parse(apt.attachments) : apt.attachments;
                      if (Array.isArray(parsed)) attCount = parsed.length;
                    }
                  } catch { }

                  return (
                    <div key={apt._id} className="admin-mobile-card">
                      {/* Header: Name + Status */}
                      <div className="admin-mobile-card__header">
                        <div>
                          <div className="admin-mobile-card__patient-name">{apt.patientName}</div>
                          <div className="admin-mobile-card__date-small">
                            {bookingTypeOf(apt) === 'consultation' ? <>💻 Online consultation · received {new Date(apt.createdAt).toLocaleDateString()}</> : <>📅 {new Date(apt.appointmentDate).toLocaleDateString()} at {apt.appointmentTime}</>}
                          </div>
                        </div>
                        <span
                          style={{
                            padding: '0.25rem 0.65rem',
                            borderRadius: '50px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            ...pillStyle(apt.status),
                          }}
                        >
                          {STATUS_LABELS[apt.status] || apt.status}
                        </span>
                      </div>

                      {/* Treatment / Service */}
                      <div className="admin-mobile-card__row">
                        <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Treatment:</span>
                        <strong style={{ color: '#1e293b' }}>{apt.serviceName || 'General Consultation'}</strong>
                      </div>

                      {/* Contact Buttons */}
                      <div className="admin-mobile-card__contact-chips">
                        <a href={`tel:${apt.phone}`} className="admin-mobile-card__contact-chip">
                          <Phone size={13} color="#059669" />
                          <span>{apt.phone}</span>
                        </a>
                        {apt.email && (
                          <a href={`mailto:${apt.email}`} className="admin-mobile-card__contact-chip">
                            <Mail size={13} color="#2563eb" />
                            <span>{apt.email}</span>
                          </a>
                        )}
                      </div>

                      {/* Photos and Link */}
                      <div className="admin-mobile-card__footer">
                        {attCount > 0 ? (
                          <span style={{ fontSize: '0.78rem', color: '#2563eb', fontWeight: 600 }}>
                            📷 {attCount} {attCount === 1 ? 'Photo' : 'Photos'} Attached
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>No attachments</span>
                        )}

                        <Link
                          href="/admin/appointments"
                          style={{
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            color: '#451271',
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          Manage &rarr;
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </AdminLayout>
  );
};

export default AdminDashboard;
