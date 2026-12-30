'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, CheckCircle, Mail, MessageSquare, Phone, Plus, Search, Star, Trash2, Video, X } from 'lucide-react';
import toast from 'react-hot-toast';
import AdminLayout from '@/components/AdminLayout/AdminLayout';
import { AdminModal, AdminPageHeader, Field, StatusToggle } from '@/components/AdminLayout/AdminUI';
import { LoadErrorBanner, loadErrorMessage } from '@/components/AdminLayout/AdminAlerts';
import { apiError } from '@/lib/apiError';
import { appointmentsAPI, feedbackAPI } from '@/lib/api';
import {
  COUNTRY_PHONE_LIST,
  getCountryConfig,
  validateEmail,
  validateFullName,
  validatePhoneNumber,
} from '@/lib/phoneValidation';

/*
 * Patient Feedback: messages (with a video) sent from the Contact page, and reviews the clinic adds
 * itself with "Add Feedback". The "Shown on website" switch decides which video reviews appear in
 * Patient Reviews on the website's Testimonials and Dental Tourism pages.
 */

interface FeedbackItem {
  _id: string;
  name: string;
  phone: string;
  email: string;
  subject: string;
  message: string;
  rating?: number;
  status?: string;
  createdAt: string;
  hasVideo?: boolean;
  videoUrl?: string | null;
  videoName?: string | null;
  videoSize?: string | null;
  isPublishedToTestimonials?: boolean;
}

type Filter = 'all' | 'shown' | 'hidden' | 'new';

const MAX_VIDEO_MB = 50;
const isVideoFile = (file: File) =>
  file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv|avi|3gp|ogv)$/i.test(file.name);

/** Links to our own /uploads folder are made relative, so they work on any domain. */
const playableUrl = (url?: string | null) => {
  if (!url) return '';
  const i = url.indexOf('/uploads/');
  return i > 0 && /^https?:\/\//i.test(url) ? url.slice(i) : url;
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const Stars: React.FC<{ value: number; size?: number }> = ({ value, size = 14 }) => (
  <span className="feedback-card__stars" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((i) => (
      <Star key={i} size={size} fill={i <= value ? '#f59e0b' : '#e5e7eb'} color={i <= value ? '#d97706' : '#d1d5db'} aria-hidden="true" />
    ))}
  </span>
);

/* ── Add Feedback form (same fields as the Contact page) ─────────────────── */

const EMPTY_FORM = { name: '', phone: '', email: '', subject: '', message: '', rating: 5, showOnWebsite: true };

const AddFeedbackModal: React.FC<{ onClose: () => void; onAdded: (item: FeedbackItem) => void }> = ({ onClose, onAdded }) => {
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [country, setCountry] = useState('India');
  const [video, setVideo] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cfg = getCountryConfig(country);
  const maxDigits = Math.max(...(cfg.digitLengths || [10]));

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const set = (k: keyof typeof EMPTY_FORM, v: string | number | boolean) => {
    setForm((p) => ({ ...p, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };

  const chooseVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isVideoFile(file)) return setErrors((x) => ({ ...x, video: 'Please choose a video file (MP4, MOV or WebM).' }));
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      return setErrors((x) => ({ ...x, video: `This video is larger than ${MAX_VIDEO_MB} MB. Please choose a shorter or smaller video.` }));
    }
    setErrors((x) => ({ ...x, video: '' }));
    setVideo(file);
    setPreview(URL.createObjectURL(file));
  };

  const validate = () => {
    const e: Record<string, string> = {};
    const n = validateFullName(form.name);
    if (!n.isValid) e.name = n.error || 'Please enter the patient’s name.';
    const ph = validatePhoneNumber(form.phone, country);
    if (!ph.isValid) e.phone = ph.error || 'Please enter a valid phone number.';
    const em = validateEmail(form.email);
    if (!em.isValid) e.email = em.error || 'Please enter a valid email address.';
    if (form.message.trim().length < 5) e.message = 'Please write the patient’s feedback (at least 5 characters).';
    if (!video) e.video = 'Please add the patient’s feedback video.';
    return e;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length || !video) return;
    setSaving(true);
    try {
      // 1. Upload the video.
      setUploadPct(0);
      const up = new FormData();
      up.append('files', video);
      let url: string | undefined;
      try {
        const res = await appointmentsAPI.uploadAttachments(up, (p) => setUploadPct(Math.min(p, 99)));
        url = res.data?.files?.[0]?.url;
      } catch (err) {
        setErrors((x) => ({ ...x, video: apiError(err, 'The video could not be uploaded. Check the internet connection and try again.') }));
        return;
      }
      if (!url) {
        setErrors((x) => ({ ...x, video: 'The video could not be uploaded. Please try again.' }));
        return;
      }
      setUploadPct(null);

      // 2. Save the feedback.
      const ph = validatePhoneNumber(form.phone, country);
      const res = await feedbackAPI.create({
        addedByAdmin: true,
        showOnWebsite: form.showOnWebsite,
        name: form.name.trim(),
        phone: ph.formatted || `${cfg.code} ${form.phone.trim()}`,
        email: form.email.trim(),
        subject: form.subject.trim(),
        message: form.message.trim(),
        rating: form.rating,
        videoUrl: url,
        videoName: video.name,
        videoSize: `${(video.size / (1024 * 1024)).toFixed(1)} MB`,
      });
      onAdded(res.data.data);
    } catch (err) {
      toast.error(apiError(err, 'The feedback could not be saved. Please try again.'));
    } finally {
      setSaving(false);
      setUploadPct(null);
    }
  };

  const close = () => { if (!saving) onClose(); };

  return (
    <AdminModal
      title="Add Feedback"
      onClose={close}
      wide
      footer={
        <>
          <button type="button" className="admin-btn admin-btn--ghost" onClick={close} disabled={saving}>Cancel</button>
          <button type="submit" form="add-feedback-form" className="admin-btn admin-btn--primary" disabled={saving}>
            {uploadPct !== null ? `Uploading video ${uploadPct}%…` : saving ? 'Saving…' : 'Add Feedback'}
          </button>
        </>
      }
    >
      <form id="add-feedback-form" onSubmit={submit} className="admin-form-grid" noValidate>
        <Field label="Full name" required>
          <input className="admin-input" value={form.name} maxLength={100} autoComplete="off" onChange={(e) => set('name', e.target.value)} aria-invalid={!!errors.name} />
          {errors.name && <span className="admin-field__error">{errors.name}</span>}
        </Field>
        <Field label="Email" required>
          <input className="admin-input" type="email" value={form.email} maxLength={254} autoComplete="off" onChange={(e) => set('email', e.target.value)} aria-invalid={!!errors.email} />
          {errors.email && <span className="admin-field__error">{errors.email}</span>}
        </Field>
        <Field label="Phone / WhatsApp" required full>
          <span className="feedback-phone">
            <select
              className="admin-input feedback-phone__country"
              value={country}
              aria-label="Country code"
              onChange={(e) => { setCountry(e.target.value); set('phone', ''); }}
            >
              {COUNTRY_PHONE_LIST.map((c) => (
                <option key={c.id} value={c.id}>{c.flag} {c.code} ({c.country})</option>
              ))}
            </select>
            <input
              className="admin-input"
              type="tel"
              inputMode="numeric"
              placeholder={cfg.placeholder}
              value={form.phone}
              maxLength={maxDigits}
              onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').slice(0, maxDigits))}
              aria-invalid={!!errors.phone}
            />
          </span>
          {errors.phone && <span className="admin-field__error">{errors.phone}</span>}
        </Field>
        <Field label="Subject" full>
          <input className="admin-input" value={form.subject} maxLength={150} placeholder="For example: Dental implants" onChange={(e) => set('subject', e.target.value)} />
        </Field>
        <Field label="Message" required full>
          <textarea className="admin-input" rows={4} value={form.message} maxLength={3000} onChange={(e) => set('message', e.target.value)} aria-invalid={!!errors.message} />
          {errors.message && <span className="admin-field__error">{errors.message}</span>}
        </Field>
        <Field label="Rating">
          <select className="admin-input" value={form.rating} onChange={(e) => set('rating', Number(e.target.value))}>
            {[5, 4, 3, 2, 1].map((r) => <option key={r} value={r}>{'★'.repeat(r)} {r} of 5</option>)}
          </select>
        </Field>
        <Field label="On the website">
          <select className="admin-input" value={form.showOnWebsite ? 'yes' : 'no'} onChange={(e) => set('showOnWebsite', e.target.value === 'yes')}>
            <option value="yes">Show in Patient Reviews</option>
            <option value="no">Hide for now</option>
          </select>
        </Field>

        <div className="admin-field admin-field--full">
          <span className="admin-field__label">Feedback video <span className="admin-field__req">*</span></span>
          <input ref={fileRef} type="file" accept="video/*,.mp4,.mov,.webm,.m4v" onChange={chooseVideo} hidden />
          {preview ? (
            <div className="feedback-upload">
              <video key={preview} src={preview} controls playsInline preload="metadata" className="feedback-upload__video" />
              <div className="feedback-upload__row">
                <span className="feedback-upload__name">{video?.name} ({((video?.size || 0) / (1024 * 1024)).toFixed(1)} MB)</span>
                <button type="button" className="admin-btn admin-btn--ghost" onClick={() => fileRef.current?.click()} disabled={saving}>Replace</button>
                <button type="button" className="admin-btn admin-btn--ghost feedback-upload__remove" disabled={saving}
                  onClick={() => { setVideo(null); setPreview(''); }}>
                  <X size={14} /> Remove
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className={`feedback-upload__pick ${errors.video ? 'has-error' : ''}`} onClick={() => fileRef.current?.click()}>
              <Video size={20} /> Choose the patient’s video
            </button>
          )}
          <span className="admin-field__hint">MP4, MOV or WebM, up to {MAX_VIDEO_MB} MB.</span>
          {errors.video && <span className="admin-field__error" role="alert">{errors.video}</span>}
        </div>
      </form>
    </AdminModal>
  );
};

/* ── Page ──────────────────────────────────────────────────────────────── */

const AdminFeedback: React.FC = () => {
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await feedbackAPI.getAll();
      setFeedbacks(Array.isArray(res.data?.data) ? res.data.data : []);
      setLoadError('');
      setLastUpdated(new Date());
    } catch (err) {
      setLoadError(loadErrorMessage(err, 'the feedback'));
    } finally {
      setRefreshing(false);
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    // Older versions kept copies of messages and published videos in this browser; no longer used.
    try {
      localStorage.removeItem('kayal_feedbacks');
      localStorage.removeItem('kayal_published_video_testimonials');
    } catch { /* storage unavailable */ }
    load();
  }, [load]);

  const toggleShown = async (item: FeedbackItem) => {
    const next = !item.isPublishedToTestimonials;
    setBusyId(item._id);
    setFeedbacks((l) => l.map((f) => (f._id === item._id ? { ...f, isPublishedToTestimonials: next } : f)));
    try {
      await feedbackAPI.update(item._id, { isPublishedToTestimonials: next });
      toast.success(next ? `${item.name}’s review is now shown on the website.` : `${item.name}’s review is hidden from the website.`);
    } catch (err) {
      setFeedbacks((l) => l.map((f) => (f._id === item._id ? { ...f, isPublishedToTestimonials: !next } : f)));
      toast.error(apiError(err, 'Could not change this. Please check the internet connection and try again.'));
    } finally {
      setBusyId(null);
    }
  };

  const markRead = async (item: FeedbackItem) => {
    setFeedbacks((l) => l.map((f) => (f._id === item._id ? { ...f, status: 'read' } : f)));
    try {
      await feedbackAPI.update(item._id, { status: 'read' });
    } catch (err) {
      setFeedbacks((l) => l.map((f) => (f._id === item._id ? { ...f, status: item.status } : f)));
      toast.error(apiError(err, 'Could not mark this as read. Please try again.'));
    }
  };

  const remove = async (item: FeedbackItem) => {
    if (!window.confirm(`Delete the feedback from ${item.name}? This cannot be undone.`)) return;
    try {
      await feedbackAPI.delete(item._id);
    } catch (err: any) {
      if (err?.response?.status !== 404) {
        toast.error(apiError(err, 'Could not delete this. Please check the internet connection and try again.'));
        return;
      }
    }
    setFeedbacks((l) => l.filter((f) => f._id !== item._id));
    toast.success('Feedback deleted.');
  };

  const counts = useMemo(
    () => ({
      shown: feedbacks.filter((f) => f.isPublishedToTestimonials && f.videoUrl).length,
      unread: feedbacks.filter((f) => f.status === 'unread').length,
    }),
    [feedbacks]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return feedbacks.filter((f) => {
      if (filter === 'shown' && !(f.isPublishedToTestimonials && f.videoUrl)) return false;
      if (filter === 'hidden' && f.isPublishedToTestimonials && f.videoUrl) return false;
      if (filter === 'new' && f.status !== 'unread') return false;
      if (!q) return true;
      return [f.name, f.email, f.phone, f.subject, f.message].some((v) => (v || '').toLowerCase().includes(q));
    });
  }, [feedbacks, filter, search]);

  return (
    <AdminLayout>
      <AdminPageHeader
        title="Patient Feedback"
        subtitle={`${feedbacks.length} messages · ${counts.shown} shown on the website${counts.unread ? ` · ${counts.unread} new` : ''}`}
        onRefresh={load}
        refreshing={refreshing}
        lastUpdated={lastUpdated}
        actions={
          <button type="button" className="admin-btn admin-btn--primary" onClick={() => setAdding(true)}>
            <Plus size={16} /> Add Feedback
          </button>
        }
      />

      <p className="feedback-intro">
        Feedback sent from the Contact page, and feedback you add yourself. Turn on <strong>Shown on website</strong> to
        show a patient’s video in Patient Reviews on the website.
      </p>

      {loadError && <LoadErrorBanner message={loadError} onRetry={load} retrying={refreshing} lastLoaded={lastUpdated?.toLocaleTimeString()} />}

      <div className="feedback-toolbar">
        <label className="feedback-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="admin-input"
            placeholder="Search by name, email, phone or message"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search feedback"
          />
        </label>
        <div className="feedback-filters" role="group" aria-label="Filter feedback">
          {([
            ['all', `All (${feedbacks.length})`],
            ['shown', `On website (${counts.shown})`],
            ['hidden', 'Hidden'],
            ['new', `New (${counts.unread})`],
          ] as [Filter, string][]).map(([key, text]) => (
            <button key={key} type="button" aria-pressed={filter === key}
              className={`feedback-filter ${filter === key ? 'is-active' : ''}`} onClick={() => setFilter(key)}>
              {text}
            </button>
          ))}
        </div>
      </div>

      <div className="feedback-grid">
        {visible.map((item) => {
          const url = playableUrl(item.videoUrl);
          const shown = !!item.isPublishedToTestimonials && !!url;
          return (
            <article key={item._id} className={`admin-card feedback-card ${item.status === 'unread' ? 'is-new' : ''}`}>
              {url ? (
                <video className="feedback-card__video" src={url} controls playsInline preload="metadata" aria-label={`Feedback video from ${item.name}`} />
              ) : (
                <div className="feedback-card__novideo"><Video size={18} aria-hidden="true" /> No video</div>
              )}
              <div className="admin-card__body">
                <div className="feedback-card__top">
                  <h3 className="admin-card__title">{item.name}</h3>
                  {item.status === 'unread' && <span className="feedback-card__new">New</span>}
                </div>
                <div className="feedback-card__meta">
                  <Stars value={item.rating || 5} />
                  <span><Calendar size={12} aria-hidden="true" /> {formatDate(item.createdAt)}</span>
                </div>
                {item.subject && <p className="feedback-card__subject">{item.subject}</p>}
                {item.message?.trim() && <p className="feedback-card__message">“{item.message}”</p>}
                {(item.phone || item.email) && (
                  <div className="feedback-card__contact">
                    {item.phone && <a href={`tel:${item.phone.replace(/\s/g, '')}`}><Phone size={12} aria-hidden="true" /> {item.phone}</a>}
                    {item.email && <a href={`mailto:${item.email}`}><Mail size={12} aria-hidden="true" /> {item.email}</a>}
                  </div>
                )}
                <div className="admin-card__footer">
                  <StatusToggle
                    active={shown}
                    busy={busyId === item._id}
                    disabled={!url}
                    label={`Review by ${item.name}`}
                    onText="Shown on website"
                    offText={url ? 'Hidden' : 'Needs a video'}
                    title={url ? undefined : 'Only feedback with a video can be shown on the website.'}
                    onChange={() => toggleShown(item)}
                  />
                  <div className="admin-card__footer-actions">
                    {item.status === 'unread' && (
                      <button type="button" className="admin-icon-btn admin-icon-btn--edit" onClick={() => markRead(item)} aria-label={`Mark feedback from ${item.name} as read`} title="Mark as read">
                        <CheckCircle size={14} />
                      </button>
                    )}
                    <button type="button" className="admin-icon-btn admin-icon-btn--delete" onClick={() => remove(item)} aria-label={`Delete feedback from ${item.name}`} title="Delete">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
        {loaded && visible.length === 0 && (
          <div className="admin-empty feedback-grid__empty">
            <MessageSquare size={40} aria-hidden="true" />
            <p>{feedbacks.length ? 'No feedback matches this search or filter.' : 'No feedback yet. Feedback sent from the Contact page will appear here.'}</p>
          </div>
        )}
      </div>

      {adding && (
        <AddFeedbackModal
          onClose={() => setAdding(false)}
          onAdded={(item) => {
            setAdding(false);
            setFeedbacks((l) => [item, ...l]);
            toast.success(item.isPublishedToTestimonials ? 'Feedback added and shown on the website.' : 'Feedback added.');
          }}
        />
      )}
    </AdminLayout>
  );
};

export default AdminFeedback;
