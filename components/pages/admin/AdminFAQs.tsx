'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Edit2 } from 'lucide-react';
import toast from 'react-hot-toast';
import AdminLayout from '@/components/AdminLayout/AdminLayout';
import { AdminPageHeader, AdminModal, Field, StatusToggle } from '@/components/AdminLayout/AdminUI';
import { apiError } from '@/lib/apiError';
import { faqsAPI } from '@/lib/api';
import type { FAQ } from '@/lib/types';

const EMPTY = { question: '', answer: '', displayOrder: '0', status: 'active' as 'active' | 'inactive' };

const AdminFAQs: React.FC = () => {
  const [faqs, setFaqs] = useState<FAQ[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<FAQ | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const r = await faqsAPI.getAllAdmin();
      setFaqs(Array.isArray(r.data?.data) ? r.data.data : []);
      setLastUpdated(new Date());
    } catch (err) {
      toast.error(apiError(err, 'Could not load FAQs'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY, displayOrder: String(faqs.length + 1) });
    setFormError('');
    setShowForm(true);
  };
  const openEdit = (f: FAQ) => {
    setEditing(f);
    setForm({ question: f.question, answer: f.answer, displayOrder: String(f.displayOrder ?? 0), status: f.status });
    setFormError('');
    setShowForm(true);
  };
  const closeForm = useCallback(() => setShowForm(false), []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const data = { question: form.question, answer: form.answer, displayOrder: Number(form.displayOrder) || 0, status: form.status };
      if (editing) await faqsAPI.update(editing._id, data);
      else await faqsAPI.create(data);
      toast.success(editing ? 'FAQ updated' : 'FAQ added');
      setShowForm(false);
      fetchData();
    } catch (err) {
      setFormError(apiError(err, 'Could not save the FAQ. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (f: FAQ) => {
    const status = f.status === 'active' ? 'inactive' : 'active';
    setBusyId(f._id);
    setFaqs((list) => list.map((x) => (x._id === f._id ? { ...x, status } : x)));
    try {
      await faqsAPI.update(f._id, { status });
      toast.success(status === 'active' ? 'FAQ is now shown on the website' : 'FAQ hidden from the website');
    } catch (err) {
      setFaqs((list) => list.map((x) => (x._id === f._id ? { ...x, status: f.status } : x)));
      toast.error(apiError(err, 'Could not change status'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (f: FAQ) => {
    if (!window.confirm('Delete this FAQ? This cannot be undone.')) return;
    try {
      await faqsAPI.delete(f._id);
      toast.success('FAQ deleted');
      fetchData();
    } catch (err) {
      toast.error(apiError(err, 'Could not delete FAQ'));
    }
  };

  const activeCount = faqs.filter((f) => f.status === 'active').length;

  return (
    <AdminLayout>
      <AdminPageHeader
        title="FAQs"
        subtitle={`${faqs.length} questions · ${activeCount} shown on the website`}
        onRefresh={fetchData}
        refreshing={loading}
        lastUpdated={lastUpdated}
        actions={
          <button type="button" className="admin-btn admin-btn--primary" onClick={openCreate}>
            <Plus size={16} /> Add FAQ
          </button>
        }
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {faqs.map((faq) => (
          <article key={faq._id} className={`admin-card ${faq.status !== 'active' ? 'is-inactive' : ''}`}>
            <div className="admin-card__body">
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                <span className="admin-day-chip" title="Display order" style={{ flexShrink: 0, marginTop: 2 }}>#{faq.displayOrder}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3 className="admin-card__title" style={{ fontSize: '0.92rem' }}>{faq.question}</h3>
                  <p className="admin-card__muted" style={{ marginTop: '0.35rem', lineHeight: 1.6 }}>{faq.answer}</p>
                </div>
              </div>
              <div className="admin-card__footer">
                <StatusToggle active={faq.status === 'active'} busy={busyId === faq._id} label="FAQ" onChange={() => toggleStatus(faq)} />
                <div className="admin-card__footer-actions">
                  <button type="button" className="admin-icon-btn admin-icon-btn--edit" onClick={() => openEdit(faq)} aria-label="Edit FAQ" title="Edit">
                    <Edit2 size={14} />
                  </button>
                  <button type="button" className="admin-icon-btn admin-icon-btn--delete" onClick={() => handleDelete(faq)} aria-label="Delete FAQ" title="Delete">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          </article>
        ))}
        {!loading && faqs.length === 0 && <div className="admin-empty">No FAQs yet. Add your first question.</div>}
      </div>

      {showForm && (
        <AdminModal
          title={editing ? 'Edit FAQ' : 'Add FAQ'}
          onClose={closeForm}
          footer={
            <>
              <button type="button" className="admin-btn admin-btn--ghost" onClick={closeForm}>Cancel</button>
              <button type="submit" form="faq-form" className="admin-btn admin-btn--primary" disabled={saving}>
                {saving ? 'Saving…' : editing ? 'Update FAQ' : 'Add FAQ'}
              </button>
            </>
          }
        >
          <form id="faq-form" onSubmit={handleSubmit} className="admin-form-grid">
            <Field label="Question" required full>
              <input className="admin-input" value={form.question} required minLength={5} maxLength={500}
                onChange={(e) => setForm((p) => ({ ...p, question: e.target.value }))} />
            </Field>
            <Field label="Answer" required full>
              <textarea className="admin-input" rows={5} value={form.answer} required maxLength={5000}
                onChange={(e) => setForm((p) => ({ ...p, answer: e.target.value }))} />
            </Field>
            <Field label="Display order" hint="Lower numbers appear first.">
              <input className="admin-input" type="number" min={0} max={9999} value={form.displayOrder}
                onChange={(e) => setForm((p) => ({ ...p, displayOrder: e.target.value }))} />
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

export default AdminFAQs;
