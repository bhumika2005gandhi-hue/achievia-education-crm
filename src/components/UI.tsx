import React from 'react';
import { Check, Search, X } from 'lucide-react';

export type BadgeTone =
  | 'slate'
  | 'navy'
  | 'teal'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'sky'
  | 'indigo';

export function getStatusTone(status: string): BadgeTone {
  switch (status) {
    case 'Hot':
    case 'Overdue':
    case 'Rejected':
    case 'Lost':
    case 'Inactive':
      return 'rose';
    case 'Pending':
    case 'Warm':
    case 'Documents Pending':
    case 'Partially Paid':
    case 'Contacted':
    case 'Due Today':
      return 'amber';
    case 'Cold':
    case 'Withdrawn':
    case 'Paused':
      return 'slate';
    case 'New Enquiry':
    case 'Enquiry':
    case 'Application Submitted':
    case 'Telecaller':
    case 'Upcoming':
      return 'sky';
    case 'Qualified':
    case 'Counseling Done':
    case 'Under Review':
    case 'Manager':
      return 'indigo';
    case 'Converted':
    case 'Admission Confirmed':
    case 'Paid':
    case 'Completed':
    case 'Active':
    case 'Admin':
      return 'emerald';
    case 'Refunded':
      return 'navy';
    default:
      return 'teal';
  }
}

export function StatusBadge({
  label,
  tone,
  className = '',
}: {
  label: string;
  tone?: BadgeTone;
  className?: string;
}) {
  const resolvedTone = tone ?? getStatusTone(label);
  const tones: Record<BadgeTone, string> = {
    slate: 'bg-slate-100 text-slate-700 border-slate-200',
    navy: 'bg-navy-50 text-navy-800 border-navy-200',
    teal: 'bg-teal-50 text-teal-800 border-teal-200',
    emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    rose: 'bg-rose-50 text-rose-800 border-rose-200',
    sky: 'bg-sky-50 text-sky-800 border-sky-200',
    indigo: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold border whitespace-nowrap shrink-0 ${tones[resolvedTone]} ${className}`}
    >
      {label}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  size = 'lg',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}) {
  if (!open) return null;
  const widths = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`bg-white rounded-xl border border-slate-200 shadow-2xl w-full ${widths[size]} max-h-[90vh] flex flex-col overflow-hidden`}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50">
          <div>
            <h3 className="text-lg font-bold text-navy-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} size="sm">
      <p className="text-sm text-slate-600 leading-relaxed">{message}</p>
      <div className="mt-6 flex justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-4 py-2 rounded-lg text-sm font-semibold bg-rose-600 text-white hover:bg-rose-700 transition-colors whitespace-nowrap"
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-14 px-6 text-center bg-white rounded-xl border border-dashed border-slate-300">
      <div className="mx-auto w-11 h-11 rounded-lg bg-navy-50 text-navy-800 flex items-center justify-center mb-3">
        <Search className="w-5 h-5" />
      </div>
      <h4 className="text-sm font-bold text-navy-900">{title}</h4>
      <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Toast({
  toast,
}: {
  toast: { id: number; message: string; tone: 'success' | 'info' | 'error' } | null;
}) {
  if (!toast) return null;
  const styles = {
    success: 'bg-teal-700 text-white border-teal-800',
    info: 'bg-navy-900 text-white border-navy-800',
    error: 'bg-rose-700 text-white border-rose-800',
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      <div
        role="status"
        className={`px-4 py-3 rounded-lg shadow-lg border flex items-center gap-2.5 text-sm font-medium ${styles[toast.tone]}`}
      >
        <Check className="w-4 h-4 shrink-0" />
        <span>{toast.message}</span>
      </div>
    </div>
  );
}
