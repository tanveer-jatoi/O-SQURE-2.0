import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../lib/api.js';
import { DataTable } from '../components/DataTable.jsx';

function formatTimestamp(dt) {
  if (!dt) return '—';
  return new Date(dt).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Karachi',
  });
}

export function AuditLogsPage() {
  const [page, setPage] = useState(1);
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');

  const auditQuery = useQuery({
    queryKey: ['audit-logs', page, entityType, action],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '25' });
      if (entityType) params.set('entityType', entityType);
      if (action.trim()) params.set('action', action.trim());
      return apiFetch(`/audit?${params.toString()}`);
    },
  });

  const columns = [
    {
      key: 'createdAt',
      header: 'Time (PKT)',
      render: (l) => (
        <span className="tabular-nums text-body-sm text-on-surface-variant">
          {formatTimestamp(l.createdAt)}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (l) => (
        <div>
          <p className="font-medium text-on-surface">{l.actorId?.fullName || 'System'}</p>
          <p className="text-body-sm text-on-surface-variant">{l.actorId?.email || ''}</p>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (l) => (
        <span className="rounded-md bg-surface-container-low px-2 py-0.5 font-mono text-[12px] font-semibold text-primary-container">
          {l.action}
        </span>
      ),
    },
    {
      key: 'entity',
      header: 'Entity',
      render: (l) => (
        <span className="text-body-md text-on-surface">
          {l.entityType}
          {l.entityId ? ` (${String(l.entityId).slice(-6)})` : ''}
        </span>
      ),
    },
    {
      key: 'ip',
      header: 'IP',
      render: (l) => <span className="font-mono text-body-sm">{l.ip || '—'}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
          Security (Append-Only)
        </p>
        <h2 className="font-headline-lg text-headline-lg text-on-surface">Audit Logs</h2>
      </div>

      <DataTable
        columns={columns}
        rows={auditQuery.data?.items || []}
        isLoading={auditQuery.isLoading}
        isError={auditQuery.isError}
        errorMessage={auditQuery.error?.message}
        onRetry={() => auditQuery.refetch()}
        filterSlot={
          <>
            <input
              type="text"
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by action (e.g. LOGIN_SUCCESS)..."
              className="rounded-lg border border-outline-variant bg-white px-3 py-2 text-body-md text-on-surface"
            />
            <select
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-outline-variant bg-white px-3 py-2 text-body-md text-on-surface"
            >
              <option value="">All Entities</option>
              <option value="Auth">Auth</option>
              <option value="User">User</option>
              <option value="Student">Student</option>
              <option value="Teacher">Teacher</option>
              <option value="Attendance">Attendance</option>
              <option value="Payment">Payment</option>
              <option value="FeeVoucher">FeeVoucher</option>
              <option value="SalaryPayment">SalaryPayment</option>
              <option value="Setting">Setting</option>
            </select>
          </>
        }
        page={auditQuery.data?.meta?.page || 1}
        totalPages={auditQuery.data?.meta?.totalPages || 1}
        totalItems={auditQuery.data?.meta?.total || 0}
        onPageChange={setPage}
        emptyIcon="history"
        emptyTitle="No audit logs found"
      />
    </div>
  );
}
