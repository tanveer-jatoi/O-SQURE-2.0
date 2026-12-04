import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate, formatPkr } from '../lib/formatters.js';
import { DataTable } from '../components/DataTable.jsx';
import { Modal } from '../components/Modal.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

function getCurrentMonth() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
}

export function SalaryPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [month, setMonth] = useState(getCurrentMonth);
  const [payTarget, setPayTarget] = useState(null);
  const [method, setMethod] = useState('cash');
  const [saving, setSaving] = useState(false);

  const salaryQuery = useQuery({
    queryKey: ['salary', month],
    queryFn: () => apiFetch(`/salary?month=${month}`),
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });

  async function handleMarkPaid(e) {
    e.preventDefault();
    if (!payTarget) return;
    setSaving(true);
    try {
      await apiFetch(`/salary/${payTarget.teacher._id}/pay`, {
        method: 'POST',
        body: { month, method },
      });
      showToast(`Salary marked as paid for ${payTarget.teacher.fullName}.`);
      setPayTarget(null);
      queryClient.invalidateQueries({ queryKey: ['salary', month] });
    } catch (err) {
      showToast(err.message || 'Unable to mark salary as paid.');
    } finally {
      setSaving(false);
    }
  }

  const columns = [
    {
      key: 'teacher',
      header: 'Teacher',
      render: (r) => (
        <div>
          <p className="font-medium text-on-surface">{r.teacher.fullName}</p>
          <p className="font-mono text-body-sm text-primary-container">{r.teacher.employeeId}</p>
        </div>
      ),
    },
    {
      key: 'workingDays',
      header: 'Working Days',
      render: (r) => <span className="tabular-nums">{r.workingDays}</span>,
    },
    {
      key: 'lateDays',
      header: 'Late',
      render: (r) => <span className="tabular-nums">{r.lateDays}</span>,
    },
    {
      key: 'absentDays',
      header: 'Absent',
      render: (r) => <span className="tabular-nums">{r.absentDays}</span>,
    },
    {
      key: 'deductedDays',
      header: 'Deducted Days',
      render: (r) => <span className="tabular-nums font-medium">{r.deductedDays}</span>,
    },
    {
      key: 'gross',
      header: 'Gross',
      render: (r) => <span className="tabular-nums">{formatPkr(r.gross)}</span>,
    },
    {
      key: 'deduction',
      header: 'Deduction',
      render: (r) => (
        <span className="tabular-nums text-error">
          {r.deduction > 0 ? `-${formatPkr(r.deduction)}` : formatPkr(0)}
        </span>
      ),
    },
    {
      key: 'net',
      header: 'Net Payable',
      render: (r) => <span className="tabular-nums font-bold">{formatPkr(r.net)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) =>
        r.isPaid ? (
          <div>
            <StatusBadge status="paid" />
            <p className="mt-0.5 text-body-sm text-on-surface-variant">
              {formatDate(r.salaryPayment?.paidAt)}
            </p>
          </div>
        ) : (
          <StatusBadge status="pending" label="Unpaid" />
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) =>
        r.isPaid ? (
          <span className="text-body-sm uppercase text-on-surface-variant">
            {r.salaryPayment?.method || 'paid'}
          </span>
        ) : (
          <button
            type="button"
            onClick={() => {
              setPayTarget(r);
              setMethod('cash');
            }}
            className="rounded-lg bg-primary-container px-3 py-1.5 text-label-md font-medium text-white hover:opacity-90"
          >
            Mark as paid
          </button>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
            Payroll
          </p>
          <h2 className="font-headline-lg text-headline-lg text-on-surface">Teacher Salary</h2>
        </div>

        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded-lg border border-outline-variant bg-white px-3.5 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none"
        />
      </div>

      <DataTable
        columns={columns}
        rows={salaryQuery.data?.items || []}
        isLoading={salaryQuery.isLoading}
        isError={salaryQuery.isError}
        onRetry={() => salaryQuery.refetch()}
        emptyIcon="account_balance_wallet"
        emptyTitle="No active teachers found"
      />

      <Modal
        isOpen={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Mark Salary Paid — ${payTarget?.teacher?.fullName || ''}`}
      >
        <form onSubmit={handleMarkPaid} className="space-y-4">
          <div className="rounded-xl bg-surface-container-low p-4 text-body-md text-on-surface">
            <p>
              Month: <strong>{month}</strong>
            </p>
            <p className="mt-1">
              Net Salary: <strong className="tabular-nums">{formatPkr(payTarget?.net)}</strong>{' '}
              (Deducted {payTarget?.deductedDays || 0} days)
            </p>
          </div>

          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">
              Payment Method
            </label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2 text-body-md text-on-surface"
            >
              <option value="cash">Cash</option>
              <option value="bank">Bank Transfer</option>
              <option value="jazzcash">JazzCash</option>
              <option value="easypaisa">Easypaisa</option>
            </select>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPayTarget(null)}
              className="rounded-lg border border-outline-variant bg-white px-4 py-2 text-label-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-primary-container px-4 py-2 text-label-lg font-medium text-white disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Confirm Payout'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
