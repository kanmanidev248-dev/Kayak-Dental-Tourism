'use client';

import React, { useEffect } from 'react';
import { RefreshCw, X } from 'lucide-react';

/* ── Page header: title, subtitle, Refresh button and page actions ── */
interface HeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  lastUpdated?: Date | null;
  actions?: React.ReactNode;
}

export const AdminPageHeader: React.FC<HeaderProps> = ({ title, subtitle, onRefresh, refreshing, lastUpdated, actions }) => (
  <div className="admin-page-header">
    <div className="admin-page-header__text">
      <h1 className="admin-page-header__title">{title}</h1>
      {subtitle && <p className="admin-page-header__subtitle">{subtitle}</p>}
    </div>
    <div className="admin-page-header__actions">
      {onRefresh && (
        <button
          type="button"
          className="admin-btn admin-btn--ghost"
          onClick={onRefresh}
          disabled={refreshing}
          title={lastUpdated ? `Last updated ${lastUpdated.toLocaleTimeString()}` : 'Reload data'}
        >
          <RefreshCw size={15} className={refreshing ? 'admin-spin' : ''} />
          <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
        </button>
      )}
      {actions}
    </div>
  </div>
);

/* ── Active / inactive switch ── */
interface ToggleProps {
  active: boolean;
  onChange: () => void;
  busy?: boolean;
  label: string;
  /** Words shown next to the switch (default "Active" / "Inactive"). */
  onText?: string;
  offText?: string;
  disabled?: boolean;
  title?: string;
}

export const StatusToggle: React.FC<ToggleProps> = ({ active, onChange, busy, label, onText = 'Active', offText = 'Inactive', disabled, title }) => (
  <button
    type="button"
    role="switch"
    aria-checked={active}
    aria-label={`${label}: ${active ? onText : offText}`}
    title={title}
    className={`admin-switch ${active ? 'is-on' : ''} ${disabled ? 'is-locked' : ''}`}
    onClick={onChange}
    disabled={busy || disabled}
  >
    <span className="admin-switch__track"><span className="admin-switch__thumb" /></span>
    <span className="admin-switch__label">{active ? onText : offText}</span>
  </button>
);

/* ── Form modal ── */
interface ModalProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}

export const AdminModal: React.FC<ModalProps> = ({ title, onClose, children, footer, wide }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="modal-overlay admin-modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`admin-modal ${wide ? 'admin-modal--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="admin-modal__header">
          <h2 className="admin-modal__title">{title}</h2>
          <button type="button" className="admin-icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="admin-modal__body">{children}</div>
        {footer && <div className="admin-modal__footer">{footer}</div>}
      </div>
    </div>
  );
};

/* ── Labelled form field ── */
export const Field: React.FC<{ label: string; required?: boolean; full?: boolean; hint?: string; children: React.ReactNode }> = ({
  label,
  required,
  full,
  hint,
  children,
}) => (
  <label className={`admin-field ${full ? 'admin-field--full' : ''}`}>
    <span className="admin-field__label">
      {label} {required && <span className="admin-field__req">*</span>}
    </span>
    {children}
    {hint && <span className="admin-field__hint">{hint}</span>}
  </label>
);

