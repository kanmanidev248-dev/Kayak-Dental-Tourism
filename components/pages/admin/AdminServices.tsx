'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Edit2, Stethoscope, ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';
import AdminLayout from '@/components/AdminLayout/AdminLayout';
import { AdminPageHeader, AdminModal, Field, StatusToggle } from '@/components/AdminLayout/AdminUI';
import { apiError } from '@/lib/apiError';
import { servicesAPI } from '@/lib/api';
import type { Service } from '@/lib/types';

const EMPTY = {
  name: '',
  shortDescription: '',
  description: '',
  benefits: '',
  treatmentProcess: '',
  whoNeeds: '',
  duration: '',
  status: 'active' as 'active' | 'inactive',
};

const AdminServices: React.FC = () => {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [image, setImage] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const r = await servicesAPI.getAllAdmin();
      setServices(Array.isArray(r.data?.data) ? r.data.data : []);
      setLastUpdated(new Date());
    } catch (err) {
      toast.error(apiError(err, 'Could not load services'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY });
    setImage(null);
    setFormError('');
    setShowForm(true);
  };

  const openEdit = (s: Service) => {
    setEditing(s);
    setForm({
      name: s.name,
      shortDescription: s.shortDescription || '',
      description: s.description || '',
      benefits: (s.benefits || []).join('\n'),
      treatmentProcess: s.treatmentProcess || '',
      whoNeeds: s.whoNeeds || '',
      duration: s.duration || '',
      status: s.status,
    });
    setImage(null);
    setFormError('');
    setShowForm(true);
  };

  const closeForm = useCallback(() => setShowForm(false), []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (k === 'benefits') {
          const list = String(v).split('\n').map((b) => b.trim()).filter(Boolean);
          // An empty JSON list clears benefits; otherwise send each line.
          if (list.length) list.forEach((b) => fd.append('benefits[]', b));
          else fd.append('benefits', '[]');
        } else fd.append(k, String(v));
      });
      if (image) fd.append('image', image);
      if (editing) await servicesAPI.update(editing._id, fd);
      else await servicesAPI.create(fd);
      toast.success(editing ? 'Service updated' : 'Service added');
      setShowForm(false);
      fetchData();
    } catch (err) {
      setFormError(apiError(err, 'Could not save the service. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (s: Service) => {
    const status = s.status === 'active' ? 'inactive' : 'active';
    setBusyId(s._id);
    setServices((list) => list.map((x) => (x._id === s._id ? { ...x, status } : x)));
    try {
      const fd = new FormData();
      fd.append('status', status);
      await servicesAPI.update(s._id, fd);
      toast.success(`${s.name} is now ${status === 'active' ? 'visible on' : 'hidden from'} the website`);
    } catch (err) {
      setServices((list) => list.map((x) => (x._id === s._id ? { ...x, status: s.status } : x)));
      toast.error(apiError(err, 'Could not change status'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (s: Service) => {
    if (!window.confirm(`Delete "${s.name}"? This cannot be undone.`)) return;
    try {
      await servicesAPI.delete(s._id);
      toast.success('Service deleted');
      fetchData();
    } catch (err) {
      toast.error(apiError(err, 'Could not delete service'));
    }
  };

  const activeCount = services.filter((s) => s.status === 'active').length;

  return (
    <AdminLayout>
      <AdminPageHeader
        title="Services"
        subtitle={`${services.length} services · ${activeCount} shown on the website`}
        onRefresh={fetchData}
        refreshing={loading}
        lastUpdated={lastUpdated}
        actions={
          <button type="button" className="admin-btn admin-btn--primary" onClick={openCreate}>
            <Plus size={16} /> Add Service
          </button>
        }
      />

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Service</th>
              <th>Duration</th>
              <th>Website</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {services.map((s) => (
              <tr key={s._id} className={s.status !== 'active' ? 'is-inactive' : ''}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ width: 40, height: 40, borderRadius: 10, overflow: 'hidden', background: '#f5f3ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#7c3aed', flexShrink: 0 }}>
                      {s.image ? <img src={s.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Stethoscope size={17} />}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="admin-table__primary">{s.name}</div>
                      <div className="admin-table__secondary">{s.shortDescription || `/${s.slug}`}</div>
                    </div>
                  </div>
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>{s.duration || '—'}</td>
                <td>
                  <StatusToggle active={s.status === 'active'} busy={busyId === s._id} label={s.name} onChange={() => toggleStatus(s)} />
                </td>
                <td>
                  <div className="admin-table__actions">
                    {s.status === 'active' && (
                      <a className="admin-icon-btn" href={`/services/${s.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`View ${s.name} on website`} title="View on website">
                        <ExternalLink size={14} />
                      </a>
                    )}
                    <button type="button" className="admin-icon-btn admin-icon-btn--edit" onClick={() => openEdit(s)} aria-label={`Edit ${s.name}`} title="Edit">
                      <Edit2 size={14} />
                    </button>
                    <button type="button" className="admin-icon-btn admin-icon-btn--delete" onClick={() => handleDelete(s)} aria-label={`Delete ${s.name}`} title="Delete">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && services.length === 0 && (
              <tr><td colSpan={4} className="admin-empty">No services yet. Add your first service.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <AdminModal
          wide
          title={editing ? 'Edit Service' : 'Add Service'}
          onClose={closeForm}
          footer={
            <>
              <button type="button" className="admin-btn admin-btn--ghost" onClick={closeForm}>Cancel</button>
              <button type="submit" form="service-form" className="admin-btn admin-btn--primary" disabled={saving}>
                {saving ? 'Saving…' : editing ? 'Update Service' : 'Add Service'}
              </button>
            </>
          }
        >
          <form id="service-form" onSubmit={handleSubmit} className="admin-form-grid">
            <Field label="Service name" required>
              <input className="admin-input" value={form.name} required maxLength={120}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            </Field>
            <Field label="Duration" hint="e.g. 2–3 visits, 60 minutes">
              <input className="admin-input" value={form.duration} maxLength={100}
                onChange={(e) => setForm((p) => ({ ...p, duration: e.target.value }))} />
            </Field>
            <Field label="Short description" full hint="Shown on the treatment cards.">
              <input className="admin-input" value={form.shortDescription} maxLength={500}
                onChange={(e) => setForm((p) => ({ ...p, shortDescription: e.target.value }))} />
            </Field>
            <Field label="Full description" full>
              <textarea className="admin-input" rows={4} value={form.description} maxLength={5000}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
            </Field>
            <Field label="Benefits" full hint="One benefit per line.">
              <textarea className="admin-input" rows={3} value={form.benefits}
                onChange={(e) => setForm((p) => ({ ...p, benefits: e.target.value }))} />
            </Field>
            <Field label="Treatment process">
              <textarea className="admin-input" rows={3} value={form.treatmentProcess} maxLength={5000}
                onChange={(e) => setForm((p) => ({ ...p, treatmentProcess: e.target.value }))} />
            </Field>
            <Field label="Who needs it">
              <textarea className="admin-input" rows={3} value={form.whoNeeds} maxLength={3000}
                onChange={(e) => setForm((p) => ({ ...p, whoNeeds: e.target.value }))} />
            </Field>
            <Field label="Image" hint="JPG, PNG or WEBP, up to 5MB.">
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

export default AdminServices;
