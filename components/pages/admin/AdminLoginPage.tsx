'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { authAPI } from '@/lib/api';

const AdminLoginPage: React.FC = () => {
  const router = useRouter();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.email || !form.password) { setError('Please fill in all fields'); return; }
    setLoading(true);
    setError('');

    const cleanEmail = form.email.trim().toLowerCase();

    try {
      // Authentication is decided by the server only — no client-side fallbacks.
      const res = await authAPI.login(cleanEmail, form.password);
      if (!res.data?.token) throw new Error('No token returned');
      localStorage.setItem('kayal_admin_token', res.data.token);
      localStorage.setItem('kayal_admin_user', JSON.stringify(res.data.user || { name: 'Admin', email: cleanEmail, role: 'admin' }));
      router.replace('/admin/dashboard');
      return;
    } catch (err: any) {
      const status = err?.response?.status;
      setError(
        status === 429
          ? err.response.data?.message || 'Too many attempts. Please wait and try again.'
          : status === 401 || status === 400
            ? 'Invalid email or password.'
            : 'We could not connect right now. Please check your internet connection and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-area" style={{
      minHeight: '100vh',
      background: 'radial-gradient(circle at top, #350d58 0%, #150324 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '1.5rem'
    }}>
      <div style={{
        background: 'linear-gradient(180deg, #240840 0%, #1a062e 100%)',
        border: '1.5px solid rgba(36, 224, 225, 0.45)',
        borderRadius: '24px',
        padding: '3rem 2.25rem',
        width: '100%',
        maxWidth: 430,
        boxShadow: '0 25px 55px rgba(0, 0, 0, 0.65), 0 0 35px rgba(36, 224, 225, 0.15)'
      }}>
        {/* Brand Logo & Heading */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <img
            src="/assets/kayal-brand-logo.png"
            alt="Kayal Dental Tourism"
            style={{
              height: '76px',
              width: 'auto',
              objectFit: 'contain',
              margin: '0 auto 1.25rem',
              display: 'block',
              filter: 'drop-shadow(0 4px 14px rgba(36, 224, 225, 0.3))'
            }}
          />
          <h1 style={{ fontSize: '1.55rem', fontWeight: 800, color: '#ffffff', letterSpacing: '-0.02em', margin: '0 0 0.35rem 0' }}>
            Admin Portal
          </h1>
          <p style={{ color: 'rgba(255, 255, 255, 0.7)', fontSize: '0.85rem', margin: 0 }}>
            Secure Bookings &amp; Appointments Management
          </p>
        </div>

        {error && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.18)',
            border: '1px solid rgba(239, 68, 68, 0.45)',
            borderRadius: 10,
            padding: '0.75rem 1rem',
            fontSize: '0.875rem',
            color: '#fca5a5',
            marginBottom: '1.25rem',
            textAlign: 'center'
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          <div className="form-group">
            <label className="form-label" style={{ color: '#24E0E1', fontSize: '0.85rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '0.45rem' }}>
              <Mail size={14} color="#24E0E1" /> Email Address
            </label>
            <input
              className="form-input"
              type="email"
              placeholder="you@clinic.com"
              value={form.email}
              onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
              autoComplete="username"
              required
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1.5px solid rgba(36, 224, 225, 0.35)',
                color: '#ffffff',
                borderRadius: '12px',
                padding: '0.75rem 1rem',
                fontSize: '0.95rem'
              }}
            />
          </div>

          <div className="form-group">
            <label className="form-label" style={{ color: '#24E0E1', fontSize: '0.85rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '0.45rem' }}>
              <Lock size={14} color="#24E0E1" /> Password
            </label>
            <div style={{ position: 'relative' }}>
              <input
                className="form-input"
                type={showPw ? 'text' : 'password'}
                placeholder="Enter password"
                value={form.password}
                onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1.5px solid rgba(36, 224, 225, 0.35)',
                  color: '#ffffff',
                  borderRadius: '12px',
                  padding: '0.75rem 2.75rem 0.75rem 1rem',
                  fontSize: '0.95rem',
                  width: '100%'
                }}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowPw(!showPw)}
                style={{
                  position: 'absolute',
                  right: '0.85rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: '#24E0E1'
                }}
              >
                {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{
              marginTop: '0.6rem',
              padding: '0.85rem',
              borderRadius: '12px',
              border: 'none',
              background: 'linear-gradient(135deg, #24E0E1 0%, #00b4d8 100%)',
              color: '#240840',
              fontWeight: 800,
              fontSize: '1rem',
              cursor: loading ? 'not-allowed' : 'pointer',
              boxShadow: '0 4px 18px rgba(36, 224, 225, 0.4)',
              transition: 'all 0.2s ease',
            }}
          >
            {loading ? 'Logging in...' : 'Login to Admin Panel'}
          </button>
        </form>

        <p style={{ marginTop: '1.5rem', textAlign: 'center', fontSize: '0.78rem', color: 'rgba(255, 255, 255, 0.55)' }}>
          Authorised clinic staff only. All sign-in attempts are logged.
        </p>
      </div>
    </div>
  );
};
export default AdminLoginPage;
