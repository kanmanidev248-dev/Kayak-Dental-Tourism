'use client';

import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, CheckCircle2, ChevronDown, Mail, RefreshCw, Send, WifiOff } from 'lucide-react';
import { emailAPI } from '@/lib/api';
import { apiError } from '@/lib/apiError';
import type { EmailHealth, EmailResult } from '@/lib/types';

/*
 * How the admin panel reports problems instead of hiding them:
 *  - LoadErrorBanner: the data could not be loaded. Keeps what's on screen and offers Retry.
 *  - EmailHealthBanner: website email is off, failing, or some emails failed recently.
 *  - showEmailResult: after an action, says whether the patient's email went out, with Resend.
 */

/** Human-readable message for a failed admin request (offline, session, server). */
export const loadErrorMessage = (err: unknown, what: string) => {
  const e = err as { response?: { status?: number; data?: { message?: string } }; code?: string };
  if (typeof navigator !== 'undefined' && !navigator.onLine) return `You're offline, so ${what} couldn't be loaded. Check the internet connection.`;
  if (!e?.response) return `Couldn't reach the server to load ${what}. Check the internet connection and try again.`;
  if (e.response.status && e.response.status >= 500) return e.response.data?.message || `The server had a problem loading ${what}. Please try again in a moment.`;
  return apiError(err, `Couldn't load ${what}.`);
};

/* ── Load error ─────────────────────────────────────────────── */

export const LoadErrorBanner: React.FC<{
  message: string;
  onRetry: () => void;
  retrying?: boolean;
  /** When older data is still on screen, say how old it is. */
  lastLoaded?: string;
}> = ({ message, onRetry, retrying, lastLoaded }) => (
  <div className="admin-alert admin-alert--error" role="alert">
    <WifiOff size={18} className="admin-alert__icon" />
    <div className="admin-alert__body">
      <strong>{message}</strong>
      {lastLoaded ? (
        <span>The list below is from {lastLoaded} and may be out of date.</span>
      ) : (
        <span>Nothing is shown until the data loads.</span>
      )}
    </div>
    <button type="button" className="admin-btn admin-btn--ghost admin-alert__action" onClick={onRetry} disabled={retrying}>
      <RefreshCw size={15} className={retrying ? 'admin-spin' : ''} />
      {retrying ? 'Retrying…' : 'Retry'}
    </button>
  </div>
);

/* ── Result of one email after an admin action ─────────────── */

/**
 * Replace the loading toast `toastId` with the outcome: the change saved, and whether the
 * patient's email went out. A failed email gets a Resend button and stays up longer.
 */
export const showEmailResult = (savedText: string, email: EmailResult | undefined, toastId?: string, onResend?: () => void) => {
  if (!email) {
    toast.success(savedText, { id: toastId, duration: 3500 });
    return;
  }
  if (email.sent) {
    toast.success(`${savedText} Email sent to ${email.to}.`, { id: toastId, duration: 4500 });
    return;
  }
  toast(
    (t) => (
      <div className="admin-email-toast">
        <strong>{savedText}</strong>
        <span>
          {email.skipped ? 'No email was sent to the patient: ' : `The email to ${email.to} was not sent: `}
          {email.error}
        </span>
        {onResend && !email.skipped && (
          <button
            type="button"
            className="admin-btn admin-btn--ghost"
            onClick={() => {
              toast.dismiss(t.id);
              onResend();
            }}
          >
            <Send size={14} /> Resend email
          </button>
        )}
      </div>
    ),
    { id: toastId, icon: <AlertTriangle size={20} color="#b45309" />, duration: 12000 }
  );
};

/* ── Website email health ───────────────────────────────────── */

const DAY = 24 * 60 * 60 * 1000;
const timeAgo = (iso: string) => {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  return h < 24 ? `${h} h ago` : new Date(iso).toLocaleString();
};

/**
 * Shows a warning when website email is off or failing, with "Check again" and "Send test
 * email". With `showWhenOk`, also shows a small "working" line (used on the dashboard).
 */
export const EmailHealthBanner: React.FC<{ showWhenOk?: boolean }> = ({ showWhenOk }) => {
  const [health, setHealth] = useState<EmailHealth | null>(null);
  const [checking, setChecking] = useState(false);
  const [testing, setTesting] = useState(false);
  const [open, setOpen] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(async (force = false) => {
    setChecking(true);
    try {
      const r = await emailAPI.status(force);
      setHealth(r.data?.data || null);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sendTest = async () => {
    setTesting(true);
    const id = toast.loading('Sending a test email…');
    try {
      const r = await emailAPI.sendTest();
      toast.success(r.data?.message || 'Test email sent.', { id, duration: 5000 });
    } catch (err) {
      toast.error(apiError(err, 'The test email could not be sent.'), { id, duration: 9000 });
    } finally {
      setTesting(false);
      load();
    }
  };

  if (loadFailed || !health) return null;

  const failures = health.recent.filter((e) => !e.sent && !e.skipped && Date.now() - Date.parse(e.at) < DAY);
  const problem = !health.configured || !health.ok;
  if (!problem && !failures.length && !showWhenOk) return null;

  const tone = problem ? 'error' : failures.length ? 'warning' : 'ok';
  const buttons = (
    <div className="admin-alert__buttons">
      <button type="button" className="admin-btn admin-btn--ghost" onClick={() => load(true)} disabled={checking}>
        <RefreshCw size={15} className={checking ? 'admin-spin' : ''} /> Check again
      </button>
      {health.configured && (
        <button type="button" className="admin-btn admin-btn--ghost" onClick={sendTest} disabled={testing}>
          <Send size={15} /> Send test email
        </button>
      )}
    </div>
  );

  return (
    <div className={`admin-alert admin-alert--${tone}`} role={problem ? 'alert' : 'status'}>
      {tone === 'ok' ? <CheckCircle2 size={18} className="admin-alert__icon" /> : <Mail size={18} className="admin-alert__icon" />}
      <div className="admin-alert__body">
        {!health.configured ? (
          <>
            <strong>Website email is off: patients and the clinic receive no emails.</strong>
            <span>
              Add {health.missing.join(' and ')} in Hostinger hPanel → Websites → your site → Node.js → Environment variables
              (or in .env on your computer), then restart the app.
            </span>
          </>
        ) : !health.ok ? (
          <>
            <strong>Website email is not working.</strong>
            <span>{health.error}</span>
            <span className="admin-alert__meta">
              Mail server {health.host}:{health.port} · sending from {health.from} · checked {timeAgo(health.checkedAt)}
            </span>
          </>
        ) : failures.length ? (
          <>
            <strong>
              {failures.length} email{failures.length > 1 ? 's' : ''} failed in the last 24 hours.
            </strong>
            <span>Email is working now. Use “Resend email” on a booking to send it again.</span>
          </>
        ) : (
          <>
            <strong>Website email is working.</strong>
            <span className="admin-alert__meta">
              Booking and message notices go to {health.clinicTo.join(', ') || '(no clinic address set)'} · sent from {health.from}
            </span>
          </>
        )}

        {failures.length > 0 && (
          <>
            <button type="button" className="admin-alert__toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              <ChevronDown size={14} style={{ transform: open ? 'rotate(180deg)' : undefined }} />
              {open ? 'Hide' : 'Show'} failed emails
            </button>
            {open && (
              <ul className="admin-alert__list">
                {failures.map((f) => (
                  <li key={f.id}>
                    <strong>{f.ref ? `${f.ref}: ` : ''}{f.subject}</strong>
                    <span>
                      To {f.to} · {timeAgo(f.at)}
                    </span>
                    <span>{f.error}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      {buttons}
    </div>
  );
};
