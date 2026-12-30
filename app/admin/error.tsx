'use client'; // Error boundaries must be Client Components

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import '@/styles/AdminUI.css';

/**
 * Shown when an admin page crashes while rendering, instead of a blank screen.
 * `retry` re-renders the page; the details stay in the browser console and server logs.
 */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error('[Admin] Page error:', error);
  }, [error]);

  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;

  return (
    <div className="admin-area" style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem 1rem' }}>
      <div
        role="alert"
        style={{ maxWidth: 480, width: '100%', background: '#fff', border: '1.5px solid #fecaca', borderRadius: 16, padding: '2rem 1.5rem', textAlign: 'center', boxShadow: '0 8px 30px rgba(0,0,0,0.06)' }}
      >
        <AlertTriangle size={40} color="#dc2626" style={{ marginBottom: '0.75rem' }} />
        <h1 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#1f2937', margin: '0 0 0.5rem' }}>This admin page ran into a problem</h1>
        <p style={{ color: '#4b5563', fontSize: '0.9rem', lineHeight: 1.6, margin: '0 0 1.25rem' }}>
          Your data is safe: nothing was changed. Try again, or go back to the dashboard. If it keeps happening, reload the
          browser tab.
        </p>
        <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="admin-btn admin-btn--primary" onClick={() => retry()}>
            <RefreshCw size={15} /> Try again
          </button>
          <Link href="/admin/dashboard" className="admin-btn admin-btn--ghost" style={{ textDecoration: 'none' }}>
            Go to dashboard
          </Link>
        </div>
        {digest && <p style={{ marginTop: '1rem', fontSize: '0.72rem', color: '#9ca3af' }}>Error reference: {digest}</p>}
      </div>
    </div>
  );
}
