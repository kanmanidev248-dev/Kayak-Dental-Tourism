'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Edit2, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import AdminLayout from '@/components/AdminLayout/AdminLayout';
import { AdminPageHeader, AdminModal, Field, StatusToggle } from '@/components/AdminLayout/AdminUI';
import { apiError } from '@/lib/apiError';
import { doctorsAPI } from '@/lib/api';
import type { Doctor } from '@/lib/types';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const EMPTY = {
  name: '',
  qualification: '',
  specialization: '',
  experience: '',
  description: '',
  availability: DAYS.slice(0, 6),
  status: 'active' as 'active' | 'inactive',
};

const AdminDoctors: React.FC = () => {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Doctor | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [image, setImage] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchDoctors = useCallback(async () => {
    setLoading(true);
    try {
      const r = await doctorsAPI.getAllAdmin();
      setDoctors(Array.isArray(r.data?.data) ? r.data.data : []);
      setLastUpdated(new Date());
    } catch (err) {
      toast.error(apiError(err, 'Could not load doctors'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchDoctors(); }, [fetchDoctors]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY });
    setImage(null);
    setFormError('');
    setShowForm(true);
  };

  const openEdit = (doc: Doctor) => {
    setEditing(doc);
    setForm({
      name: doc.name,
      qualification: doc.qualification,
      specialization: doc.specialization,
      experience: String(doc.experience ?? ''),
      description: doc.description,
      availability: doc.availability?.length ? doc.availability : DAYS.slice(0, 6),
      status: doc.status,
    });
    setImage(null);
    setFormError('');
    setShowForm(true);
  };

  const closeForm = useCallback(() => setShowForm(false), []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.availability.length === 0) {
      setFormError('Select at least one available day.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (k === 'availability') (v as string[]).forEach((d) => fd.append('availability[]', d));
        else fd.append(k, String(v));
      });
      if (image) fd.append('image', image);
      if (editing) await doctorsAPI.update(editing._id, fd);
      else await doctorsAPI.create(fd);
      toast.success(editing ? 'Doctor updated' : 'Doctor added');
      setShowForm(false);
      fetchDoctors();
    } catch (err) {
      setFormError(apiError(err, 'Could not save the doctor. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (doc: Doctor) => {
    const status = doc.status === 'active' ? 'inactive' : 'active';
    setBusyId(doc._id);
    // Optimistic update so the switch responds instantly.
    setDoctors((list) => list.map((d) => (d._id === doc._id ? { ...d, status } : d)));
    try {
      const fd = new FormData();
      fd.append('status', status);
      await doctorsAPI.update(doc._id, fd);
      toast.success(`${doc.name} is now ${status === 'active' ? 'visible on' : 'hidden from'} the website`);
    } catch (err) {
      setDoctors((list) => list.map((d) => (d._id === doc._id ? { ...d, status: doc.status } : d)));
      toast.error(apiError(err, 'Could not change status'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (doc: Doctor) => {
    if (!window.confirm(`Delete ${doc.name}? This cannot be undone.`)) return;
    try {
      await doctorsAPI.delete(doc._id);
      toast.success('Doctor deleted');
      fetchDoctors();
    } catch (err) {
      toast.error(apiError(err, 'Could not delete doctor'));
    }
  };

  const toggleDay = (day: string) =>
    setForm((p) => ({
      ...p,
      availability: p.availability.includes(day) ? p.availability.filter((d) => d !== day) : [...p.availability, day],
    }));

  const activeCount = doctors.filter((d) => d.status === 'active').length;

  return (
    <AdminLayout>
      <AdminPageHeader
        title="Doctors"
        subtitle={`${doctors.length} doctors · ${activeCount} shown on the website`}
        onRefresh={fetchDoctors}
        refreshing={loading}
        lastUpdated={lastUpdated}
        actions={
          <button type="button" className="admin-btn admin-btn--primary" onClick={openCreate}>
            <Plus size={16} /> Add Doctor
          </button>
        }
      />

      <div className="admin-card-grid">
        {doctors.map((doc) => (
          <article key={doc._id} className={`admin-card ${doc.status !== 'active' ? 'is-inactive' : ''}`}>
            <div className="admin-card__media">
              {doc.image ? <img src={doc.image} alt={doc.name} loading="lazy" /> : <Users size={40} />}
            </div>
            <div className="admin-card__body">
              <h3 className="admin-card__title">{doc.name}</h3>
              <p className="admin-card__meta">{doc.specialization || '—'}</p>
              <p className="admin-card__muted">
                {[doc.qualification, Number(doc.experience) > 0 ? `${doc.experience} yrs experience` : ''].filter(Boolean).join(' · ')}
              </p>
              <div className="admin-day-chips" aria-label="Available days">
                {(doc.availability || []).map((d) => <span key={d} className="admin-day-chip">{d.slice(0, 3)}</span>)}
              </div>
              <div className="admin-card__footer">
                <StatusToggle active={doc.status === 'active'} busy={busyId === doc._id} label={doc.name} onChange={() => toggleStatus(doc)} />
                <div className="admin-card__footer-actions">
                  <button type="button" className="admin-icon-btn admin-icon-btn--edit" onClick={() => openEdit(doc)} aria-label={`Edit ${doc.name}`} title="Edit">
                    <Edit2 size={14} />
                  </button>
                  <button type="button" className="admin-icon-btn admin-icon-btn--delete" onClick={() => handleDelete(doc)} aria-label={`Delete ${doc.name}`} title="Delete">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          </article>
        ))}
        {!loading && doctors.length === 0 && (
          <div className="admin-empty" style={{ gridColumn: '1 / -1' }}>No doctors yet. Add your first doctor.</div>
        )}
      </div>

      {showForm && (
        <AdminModal
          title={editing ? 'Edit Doctor' : 'Add Doctor'}
          onClose={closeForm}
          footer={
            <>
              <button type="button" className="admin-btn admin-btn--ghost" onClick={closeForm}>Cancel</button>
              <button type="submit" form="doctor-form" className="admin-btn admin-btn--primary" disabled={saving}>
                {saving ? 'Saving…' : editing ? 'Update Doctor' : 'Add Doctor'}
              </button>
            </>
          }
        >
          <form id="doctor-form" onSubmit={handleSubmit} className="admin-form-grid">
            <Field label="Full name" required>
              <input className="admin-input" value={form.name} placeholder="Dr. …" required maxLength={100}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            </Field>
            <Field label="Qualification" required>
              <input className="admin-input" value={form.qualification} placeholder="BDS, MDS" required maxLength={150}
                onChange={(e) => setForm((p) => ({ ...p, qualification: e.target.value }))} />
            </Field>
            <Field label="Specialization" required>
              <input className="admin-input" value={form.specialization} placeholder="e.g. Orthodontist" required maxLength={150}
                onChange={(e) => setForm((p) => ({ ...p, specialization: e.target.value }))} />
            </Field>
            <Field label="Experience (years)">
              <input className="admin-input" type="number" min={0} max={70} value={form.experience} placeholder="5"
                onChange={(e) => setForm((p) => ({ ...p, experience: e.target.value }))} />
            </Field>
            <Field label="Description" full>
              <textarea className="admin-input" rows={3} value={form.description} maxLength={3000}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
            </Field>
            <Field label="Available days" full hint="Patients can only book this doctor on the selected days.">
              <div className="admin-day-picker">
                {DAYS.map((d) => (
                  <button key={d} type="button" aria-pressed={form.availability.includes(d)} onClick={() => toggleDay(d)}>
                    {d.slice(0, 3)}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Photo" hint="JPG, PNG or WEBP, up to 5MB.">
              <div className="admin-image-row">
                {(image || editing?.image) && (
                  <img className="admin-image-preview" src={image ? URL.createObjectURL(image) : editing?.image} alt="" />
                )}
                <input className="admin-input" type="file" accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setImage(e.target.files?.[0] || null)} />
              </div>
            </Field>
            <Field label="Status">
              <select className="admin-input" value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as 'active' | 'inactive' }))}>
                <option value="active">Active — shown on website</option>
                <option value="inactive">Inactive — hidden</option>
              </select>
            </Field>
          </form>
          {formError && <div className="admin-form-error" role="alert">{formError}</div>}
        </AdminModal>
      )}
    </AdminLayout>
  );
};

export default AdminDoctors;
