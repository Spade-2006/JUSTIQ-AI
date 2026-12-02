import React from 'react';

const STATUS_MAP = {
  completed: { style: 'bg-[var(--success-bg)] text-[var(--success-text)] border-[var(--success-border)]', dot: 'bg-[var(--success-dot)]' },
  success: { style: 'bg-[var(--success-bg)] text-[var(--success-text)] border-[var(--success-border)]', dot: 'bg-[var(--success-dot)]' },
  processing: { style: 'bg-[var(--accent)]/12 text-[var(--accent-text)] border-[var(--accent)]/35', dot: 'bg-[var(--accent)] animate-pulse' },
  pending: { style: 'bg-[var(--accent)]/12 text-[var(--accent-text)] border-[var(--accent)]/35', dot: 'bg-[var(--accent)] animate-pulse' },
  failed: { style: 'bg-[var(--danger)]/10 text-[var(--danger)] border-[var(--danger)]/35', dot: 'bg-[var(--danger)]' },
  cancelled: { style: 'bg-[var(--danger)]/10 text-[var(--danger)] border-[var(--danger)]/35', dot: 'bg-[var(--danger)]' },
  upcoming: { style: 'bg-[var(--badge-neutral-bg)] text-[var(--badge-neutral-text)] border-[var(--badge-neutral-border)]', dot: 'bg-[var(--badge-neutral-text)]' },
  scheduled: { style: 'bg-[var(--badge-neutral-bg)] text-[var(--badge-neutral-text)] border-[var(--badge-neutral-border)]', dot: 'bg-[var(--badge-neutral-text)]' },
  active: { style: 'bg-[var(--badge-neutral-bg)] text-[var(--badge-neutral-text)] border-[var(--badge-neutral-border)]', dot: 'bg-[var(--badge-neutral-text)]' },
  adjourned: { style: 'bg-[var(--danger)]/12 text-[var(--danger)] border-[var(--danger)]/35', dot: 'bg-[var(--danger)]' },
  rescheduled: { style: 'bg-[var(--danger)]/12 text-[var(--danger)] border-[var(--danger)]/35', dot: 'bg-[var(--danger)]' },
};
const DEFAULT_STYLE = { style: 'bg-[var(--bg-subtle)] text-[var(--text-primary)] border-[var(--border-default)]', dot: 'bg-[var(--text-secondary)]' };

export function StatusBadge({ status }) {
  const { style, dot } = STATUS_MAP[(status || '').toLowerCase()] || DEFAULT_STYLE;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-[6px] text-[11px] font-medium border ${style} tracking-wide transition-colors`}>
      <span className={`w-1.5 h-1.5 mr-1.5 rounded-full ${dot}`}></span>
      {status}
    </span>
  );
}
