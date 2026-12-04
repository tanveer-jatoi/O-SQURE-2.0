const STYLES = {
  active: 'bg-secondary-container/50 text-secondary',
  paid: 'bg-secondary-container/50 text-secondary',
  approved: 'bg-secondary-container/50 text-secondary',
  published: 'bg-secondary-container/50 text-secondary',
  present: 'bg-primary-fixed text-on-primary-fixed-variant',
  late: 'bg-tertiary-fixed text-on-tertiary-fixed-variant',
  pending: 'bg-tertiary-fixed text-on-tertiary-fixed-variant',
  partial: 'bg-tertiary-fixed text-on-tertiary-fixed-variant',
  frozen: 'bg-tertiary-fixed text-on-tertiary-fixed-variant',
  locked: 'bg-tertiary-fixed text-on-tertiary-fixed-variant',
  dropped: 'bg-error-container text-on-error-container',
  absent: 'bg-error-container text-on-error-container',
  disabled: 'bg-error-container text-on-error-container',
  inactive: 'bg-error-container text-on-error-container',
  rejected: 'bg-error-container text-on-error-container',
  cancelled: 'bg-error-container text-on-error-container',
  completed: 'bg-primary-fixed text-on-primary-fixed-variant',
  leave: 'bg-surface-container text-on-surface-variant',
  draft: 'bg-surface-container text-on-surface-variant',
  archived: 'bg-surface-container text-on-surface-variant',
};

export function StatusBadge({ status, label = null }) {
  const key = String(status || '').toLowerCase();
  const cls = STYLES[key] || 'bg-surface-container text-on-surface-variant';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 font-label-md text-label-md capitalize ${cls}`}
    >
      {label || status || '—'}
    </span>
  );
}
