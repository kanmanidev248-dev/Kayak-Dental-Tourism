'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Plus, Trash2, Edit2, X, Star, Video, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import AdminLayout from '@/components/AdminLayout/AdminLayout';
import { AdminPageHeader, StatusToggle } from '@/components/AdminLayout/AdminUI';
import { apiError } from '@/lib/apiError';
import { appointmentsAPI, testimonialsAPI } from '@/lib/api';
import { markTestimonialVideo, testimonialVideoUrl } from '@/lib/testimonialVideo';
import type { Testimonial } from '@/lib/types';
import {
  getPublishedVideos,
  unpublishVideo,
  getVideoBlobUrl,
  type PublishedVideoTestimonial,
} from '@/lib/videoStorage';

const EMPTY = { patientName: '', review: '', rating: '5', status: 'active' };
const MAX_VIDEO_MB = 100;
const isVideoFile = (file: File) =>
  file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv|avi|3gp|ogv)$/i.test(file.name);

interface VideoCardItem extends PublishedVideoTestimonial {
  videoUrl?: string;
}

const AdminTestimonials: React.FC = () => {
  const [items, setItems] = useState<Testimonial[]>([]);
  const [videoTestimonials, setVideoTestimonials] = useState<VideoCardItem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Testimonial | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [loading, setLoading] = useState(false);
  // Optional video: a newly chosen file, or the video the testimonial already has.
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState('');
  const [existingVideo, setExistingVideo] = useState('');
  const [videoError, setVideoError] = useState('');
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  // Free the preview of a chosen file when it is replaced or the form closes.
  useEffect(() => () => { if (videoPreview.startsWith('blob:')) URL.revokeObjectURL(videoPreview); }, [videoPreview]);

  const resetVideo = (existing = '') => {
    setVideoFile(null);
    setExistingVideo(existing);
    setVideoPreview(existing);
    setVideoError('');
    setUploadPct(null);
    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  const chooseVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isVideoFile(file)) { setVideoError('Please choose a video file (MP4, MOV or WebM).'); return; }
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) { setVideoError(`The video is larger than ${MAX_VIDEO_MB} MB. Please choose a shorter video.`); return; }
    setVideoError('');
    setVideoFile(file);
    setVideoPreview(URL.createObjectURL(file));
  };

  const removeVideo = () => {
    setVideoFile(null);
    setVideoPreview('');
    setVideoError('');
  };


  const fetchVideoTestimonials = async () => {
    const list = getPublishedVideos();
    const mapped: VideoCardItem[] = [];
    for (const item of list) {
      const url = await getVideoBlobUrl(item.videoKey);
      mapped.push({ ...item, videoUrl: url || undefined });
    }
    setVideoTestimonials(mapped);
  };

  const fetchData = () => {
    testimonialsAPI
      .getAllAdmin()
      .then(r => setItems(r.data?.data || []))
      .catch(err => toast.error(apiError(err, 'Could not load testimonials. Use Refresh to try again.'), { duration: 6000 }));
    fetchVideoTestimonials();
  };

  useEffect(() => {
    fetchData();
    // Auto-refresh removed on request: data reloads via the Refresh button or page reload.
  }, []);

  const handleUnpublishVideo = (item: VideoCardItem) => {
    if (window.confirm(`Remove video testimonial by ${item.patientName} from public Testimonials page?`)) {
      unpublishVideo(item._id);
      fetchVideoTestimonials();
    }
  };

  const openCreate = () => { setEditing(null); setForm({ ...EMPTY }); resetVideo(); setShowForm(true); };
  const openEdit = (t: Testimonial) => {
    setEditing(t);
    setForm({ patientName: t.patientName, review: t.review, rating: String(t.rating), status: t.status });
    resetVideo(testimonialVideoUrl(t));
    setShowForm(true);
  };
  const closeForm = () => { if (!loading) { setShowForm(false); resetVideo(); } };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('patientName', form.patientName); fd.append('review', form.review); fd.append('rating', form.rating); fd.append('status', form.status);

      // 1. Upload a newly chosen video first; the testimonial keeps a link to it.
      if (videoFile) {
        setUploadPct(0);
        const up = new FormData();
        up.append('files', videoFile);
        let res;
        try {
          res = await appointmentsAPI.uploadAttachments(up, (p) => setUploadPct(Math.min(p, 99)));
        } catch (err) {
          toast.error(apiError(err, 'The video could not be uploaded. Check the connection and try again, or choose a smaller video.'), { duration: 7000 });
          return;
        }
        const url: string | undefined = res.data?.files?.[0]?.url;
        if (!url) { toast.error('The video could not be uploaded. Please try again.'); return; }
        fd.append('image', markTestimonialVideo(url));
      } else if (existingVideo && !videoPreview) {
        fd.append('image', ''); // the admin removed the video
      }

      // 2. Save the testimonial.
      if (editing) await testimonialsAPI.update(editing._id, fd);
      else await testimonialsAPI.create(fd);
      setShowForm(false);
      resetVideo();
      toast.success(editing ? 'Testimonial updated' : 'Testimonial added');
      fetchData();
    } catch (err) {
      // Keep the form open with what was typed.
      toast.error(apiError(err, 'Could not save the testimonial. Please try again.'));
    } finally { setLoading(false); setUploadPct(null); }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete?')) return;
    try {
      await testimonialsAPI.delete(id);
      toast.success('Testimonial deleted');
    } catch (err) {
      toast.error(apiError(err, 'Could not delete the testimonial. Please try again.'));
    }
    fetchData();
  };

  const [busyId, setBusyId] = useState<string | null>(null);
  const toggleStatus = async (t: Testimonial) => {
    const status = t.status === 'active' ? 'inactive' : 'active';
    setBusyId(t._id);
    setItems(list => list.map(x => (x._id === t._id ? { ...x, status } : x)));
    try {
      const fd = new FormData();
      fd.append('status', status);
      await testimonialsAPI.update(t._id, fd);
      toast.success(status === 'active' ? 'Review is now shown on the website' : 'Review hidden from the website');
    } catch (err) {
      setItems(list => list.map(x => (x._id === t._id ? { ...x, status: t.status } : x)));
      toast.error(apiError(err, 'Could not change status'));
    } finally {
      setBusyId(null);
    }
  };

  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const refresh = async () => {
    setRefreshing(true);
    try {
      const r = await testimonialsAPI.getAllAdmin();
      setItems(Array.isArray(r.data?.data) ? r.data.data : []);
      await fetchVideoTestimonials();
      setLastUpdated(new Date());
    } catch (err) {
      toast.error(apiError(err, 'Could not load testimonials'));
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <AdminLayout>
      <div>
        <AdminPageHeader
          title="Testimonials"
          subtitle={`${items.length} reviews · ${items.filter(t => t.status === 'active').length} shown on the website`}
          onRefresh={refresh}
          refreshing={refreshing}
          lastUpdated={lastUpdated}
          actions={
            <button type="button" className="admin-btn admin-btn--primary" onClick={openCreate}>
              <Plus size={16} /> Add Testimonial
            </button>
          }
        />

        {/* Published Video Testimonials Section */}
        {videoTestimonials.length > 0 && (
          <div style={{ marginBottom: '2.5rem', background: '#f8fafc', padding: '1.5rem', borderRadius: '16px', border: '1.5px solid #24E0E1' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#451271', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Video size={20} color="#24E0E1" /> Published Patient Video Reviews ({videoTestimonials.length})
                </h2>
                <p style={{ fontSize: '0.82rem', color: 'var(--gray-500)', margin: '0.2rem 0 0 0' }}>
                  User-submitted videos approved from Contact Messages &amp; live on the public Testimonials page.
                </p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(290px, 100%), 1fr))', gap: '1.25rem' }}>
              {videoTestimonials.map(v => (
                <div key={v._id} style={{ background: 'white', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--gray-200)', boxShadow: '0 4px 12px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column' }}>
                  <div style={{ position: 'relative', aspectRatio: '16/9', background: '#000' }}>
                    {v.videoUrl ? (
                      <video
                        src={v.videoUrl}
                        controls
                        playsInline
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'white', fontSize: '0.8rem' }}>
                        Loading video...
                      </div>
                    )}
                  </div>
                  <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                      <span style={{ fontWeight: 700, color: '#451271', fontSize: '0.95rem' }}>{v.patientName}</span>
                      <div style={{ display: 'flex', gap: '1px' }}>
                        {Array.from({ length: v.rating || 5 }).map((_, i) => (
                          <Star key={i} size={12} fill="#fbbf24" color="#fbbf24" />
                        ))}
                      </div>
                    </div>
                    <span style={{ fontSize: '0.72rem', background: '#24E0E1', color: '#1c0533', padding: '0.15rem 0.5rem', borderRadius: '4px', fontWeight: 700, alignSelf: 'flex-start', marginBottom: '0.5rem' }}>
                      {v.tag || 'Patient Review'}
                    </span>
                    {v.message && (
                      <p style={{ fontSize: '0.82rem', color: 'var(--gray-600)', margin: '0 0 1rem 0', fontStyle: 'italic', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        "{v.message}"
                      </p>
                    )}
                    <div style={{ marginTop: 'auto', paddingTop: '0.75rem', borderTop: '1px solid var(--gray-100)', display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        onClick={() => handleUnpublishVideo(v)}
                        style={{
                          background: '#fee2e2',
                          color: '#ef4444',
                          border: 'none',
                          padding: '0.35rem 0.75rem',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                        }}
                        title="Remove from public Testimonials"
                      >
                        <Trash2 size={13} /> Remove Video
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(300px, 100%), 1fr))', gap: '1.25rem' }}>
          {items.map(t => (
            <div key={t._id} style={{ background: 'white', border: '1.5px solid var(--gray-100)', borderRadius: 'var(--radius-lg)', padding: '1.25rem', boxShadow: 'var(--shadow-sm)' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                <div style={{ display: 'flex', gap: '0.2rem' }}>
                  {Array.from({ length: t.rating }).map((_, i) => <Star key={i} size={14} fill="#fbbf24" color="#fbbf24" />)}
                </div>
                <StatusToggle active={t.status === 'active'} busy={busyId === t._id} label={`Review by ${t.patientName}`} onChange={() => toggleStatus(t)} />
              </div>
              {testimonialVideoUrl(t) && (
                <video
                  src={testimonialVideoUrl(t)}
                  controls
                  playsInline
                  preload="metadata"
                  style={{ width: '100%', aspectRatio: '16 / 9', background: '#000', borderRadius: 10, marginBottom: '0.75rem', display: 'block' }}
                />
              )}
              <p style={{ fontSize: '0.85rem', color: 'var(--gray-600)', lineHeight: 1.7, marginBottom: '1rem', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>"{t.review}"</p>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--gray-700)', minWidth: 0, overflowWrap: 'anywhere' }}>— {t.patientName}</span>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button type="button" aria-label={`Edit review by ${t.patientName}`} title="Edit" onClick={() => openEdit(t)} style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 6, background: 'var(--purple-50)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--purple-600)' }}><Edit2 size={13} /></button>
                  <button type="button" aria-label={`Delete review by ${t.patientName}`} title="Delete" onClick={() => handleDelete(t._id)} style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 6, background: '#fee2e2', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444' }}><Trash2 size={13} /></button>
                </div>
              </div>
            </div>
          ))}
          {items.length === 0 && (
            <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '3rem 1rem', color: 'var(--gray-500)' }}>
              <p style={{ margin: '0 0 1rem' }}>No testimonials yet.</p>
              <button type="button" className="admin-btn admin-btn--primary" onClick={openCreate}>
                <Plus size={16} /> Add Testimonial
              </button>
            </div>
          )}
        </div>
      </div>

      {showForm && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) closeForm(); }}>
          <div style={{ background: 'white', borderRadius: 'var(--radius-xl)', width: '100%', maxWidth: 520, maxHeight: '90vh', overflow: 'auto', boxShadow: 'var(--shadow-xl)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.5rem', borderBottom: '1px solid var(--gray-100)', position: 'sticky', top: 0, background: 'white' }}>
              <h2 style={{ fontWeight: 700, color: 'var(--purple-700)' }}>{editing ? 'Edit' : 'Add'} Testimonial</h2>
              <button type="button" aria-label="Close" onClick={closeForm} style={{ flexShrink: 0, width: 32, height: 32, borderRadius: 8, background: 'var(--gray-100)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={16} /></button>
            </div>
            <form onSubmit={handleSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label">Patient Name *</label>
                <input className="form-input" value={form.patientName} onChange={e => setForm(p => ({ ...p, patientName: e.target.value }))} required />
              </div>
              <div className="form-group">
                <label className="form-label">Review *</label>
                <textarea className="form-input" rows={4} value={form.review} onChange={e => setForm(p => ({ ...p, review: e.target.value }))} required />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="testimonial-video">Video (optional)</label>
                <input
                  id="testimonial-video"
                  ref={videoInputRef}
                  type="file"
                  accept="video/*,.mp4,.mov,.webm,.m4v"
                  onChange={chooseVideo}
                  style={{ display: 'none' }}
                />
                {videoPreview ? (
                  <div style={{ border: '1.5px solid var(--gray-200)', borderRadius: 12, padding: '0.6rem', background: '#f8fafc' }}>
                    <video
                      key={videoPreview}
                      src={videoPreview}
                      controls
                      playsInline
                      preload="metadata"
                      style={{ width: '100%', maxHeight: 240, background: '#000', borderRadius: 8, display: 'block' }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.6rem', flexWrap: 'wrap' }}>
                      <span style={{ flex: '1 1 100%', minWidth: 0, fontSize: '0.8rem', color: 'var(--gray-600)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {videoFile ? `${videoFile.name} (${(videoFile.size / (1024 * 1024)).toFixed(1)} MB)` : 'Current video'}
                      </span>
                      <button type="button" className="admin-btn admin-btn--ghost" onClick={() => videoInputRef.current?.click()} disabled={loading}>
                        <RefreshCw size={14} /> Replace
                      </button>
                      <button type="button" className="admin-btn admin-btn--ghost" onClick={removeVideo} disabled={loading} style={{ color: '#dc2626' }}>
                        <Trash2 size={14} /> Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    disabled={loading}
                    style={{ width: '100%', font: 'inherit', border: '2px dashed #cbd5e1', borderRadius: 12, padding: '1rem', background: '#f8fafc', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', color: 'var(--purple-700)', fontWeight: 600 }}
                  >
                    <Video size={18} /> Choose a video
                  </button>
                )}
                <small style={{ display: 'block', marginTop: '0.35rem', fontSize: '0.76rem', color: 'var(--gray-500)' }}>
                  With a video, this review is shown in the patient video section of the Testimonials page. MP4, MOV or WebM, up to {MAX_VIDEO_MB} MB.
                </small>
                {videoError && <span className="form-error" role="alert" style={{ display: 'block', marginTop: '0.35rem' }}>{videoError}</span>}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: '1rem' }}>
                <div className="form-group">
                  <label className="form-label">Rating</label>
                  <select className="form-input" value={form.rating} onChange={e => setForm(p => ({ ...p, rating: e.target.value }))}>
                    {[5,4,3,2,1].map(r => <option key={r} value={r}>{r} Stars</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Status</label>
                  <select className="form-input" value={form.status} onChange={e => setForm(p => ({ ...p, status: e.target.value }))}>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button type="button" className="btn btn-outline-purple" style={{ flex: 1 }} onClick={closeForm} disabled={loading}>Cancel</button>
                <button type="submit" className="btn btn-purple" style={{ flex: 1 }} disabled={loading}>
                  {uploadPct !== null ? `Uploading video ${uploadPct}%…` : loading ? 'Saving...' : editing ? 'Update' : 'Add'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminTestimonials;
