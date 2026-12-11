import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, getAccessToken } from '../lib/api.js';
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

async function openAuthorizedPdf(path, showToast) {
  try {
    const token = getAccessToken();
    const res = await fetch(`/api/v1${path}`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error('Unable to download PDF.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) {
    showToast(err.message || 'Unable to open PDF.');
  }
}

const inputCls =
  'w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/15';

export function FeesPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [searchParams, setSearchParams] = useSearchParams();
  const initialOverdue = searchParams.get('overdue') === 'true';

  const [tab, setTab] = useState('vouchers');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState(initialOverdue ? '' : getCurrentMonth);
  const [statusFilter, setStatusFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(initialOverdue);
  const [batchFilter, setBatchFilter] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('pending');
  const [generating, setGenerating] = useState(false);

  const [payVoucher, setPayVoucher] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [payTxId, setPayTxId] = useState('');
  const [paying, setPaying] = useState(false);

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const batchesQuery = useQuery({
    queryKey: ['batches'],
    queryFn: () => apiFetch('/batches'),
  });

  const vouchersQuery = useQuery({
    queryKey: ['vouchers', page, search, monthFilter, statusFilter, overdueOnly, batchFilter],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('q', search.trim());
      if (monthFilter && !overdueOnly) params.set('month', monthFilter);
      if (statusFilter && !overdueOnly) params.set('status', statusFilter);
      if (overdueOnly) params.set('overdue', 'true');
      if (batchFilter) params.set('batchId', batchFilter);
      return apiFetch(`/fees/vouchers?${params.toString()}`);
    },
    enabled: tab === 'vouchers',
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });

  const paymentsQuery = useQuery({
    queryKey: ['fee-payments', page, paymentStatusFilter],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (paymentStatusFilter) params.set('status', paymentStatusFilter);
      return apiFetch(`/fees/payments?${params.toString()}`);
    },
    enabled: tab === 'payments',
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });

  const receiptsQuery = useQuery({
    queryKey: ['fee-receipts', page],
    queryFn: () => apiFetch(`/fees/receipts?page=${page}&limit=20`),
    enabled: tab === 'receipts',
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });

  async function handleGenerateVouchers() {
    setGenerating(true);
    try {
      const res = await apiFetch('/fees/vouchers/generate', {
        method: 'POST',
        body: monthFilter ? { month: monthFilter } : {},
      });
      showToast(`Generated ${res.createdCount} vouchers (${res.skippedCount} skipped).`);
      queryClient.invalidateQueries({ queryKey: ['vouchers'] });
    } catch (err) {
      showToast(err.message || 'Unable to generate vouchers.');
    } finally {
      setGenerating(false);
    }
  }

  function openPayModal(voucher) {
    setPayVoucher(voucher);
    setPayAmount(String(Math.max(0, voucher.total - voucher.paidAmount)));
    setPayMethod('cash');
    setPayTxId('');
  }

  async function handleRecordPayment(e) {
    e.preventDefault();
    if (!payVoucher) return;
    setPaying(true);
    try {
      await apiFetch('/fees/payments', {
        method: 'POST',
        body: {
          voucherId: payVoucher._id,
          amount: Number(payAmount),
          method: payMethod,
          ...(payTxId.trim() ? { transactionId: payTxId.trim() } : {}),
        },
      });
      showToast('Payment recorded and receipt issued.');
      setPayVoucher(null);
      queryClient.invalidateQueries({ queryKey: ['vouchers'] });
      queryClient.invalidateQueries({ queryKey: ['fee-payments'] });
      queryClient.invalidateQueries({ queryKey: ['fee-receipts'] });
    } catch (err) {
      showToast(err.message || 'Unable to record payment.');
    } finally {
      setPaying(false);
    }
  }

  async function handleApprovePayment(paymentId) {
    try {
      await apiFetch(`/fees/payments/${paymentId}/approve`, { method: 'POST' });
      showToast('Payment approved and receipt issued.');
      queryClient.invalidateQueries({ queryKey: ['fee-payments'] });
      queryClient.invalidateQueries({ queryKey: ['vouchers'] });
      queryClient.invalidateQueries({ queryKey: ['fee-receipts'] });
    } catch (err) {
      showToast(err.message || 'Unable to approve payment.');
    }
  }

  async function handleRejectPayment(e) {
    e.preventDefault();
    if (!rejectTarget || rejectReason.trim().length < 3) return;
    try {
      await apiFetch(`/fees/payments/${rejectTarget._id}/reject`, {
        method: 'POST',
        body: { rejectReason: rejectReason.trim() },
      });
      showToast('Payment rejected.');
      setRejectTarget(null);
      setRejectReason('');
      queryClient.invalidateQueries({ queryKey: ['fee-payments'] });
    } catch (err) {
      showToast(err.message || 'Unable to reject payment.');
    }
  }

  const voucherColumns = [
    {
      key: 'voucherNo',
      header: 'Voucher #',
      render: (v) => (
        <span className="font-mono text-[13px] font-semibold text-primary-container">
          {v.voucherNo}
        </span>
      ),
    },
    {
      key: 'student',
      header: 'Student',
      render: (v) => (
        <div>
          <p className="font-medium text-on-surface">{v.studentId?.fullName || '—'}</p>
          <p className="font-mono text-body-sm text-on-surface-variant">
            {v.studentId?.rollNo || ''}
          </p>
        </div>
      ),
    },
    { key: 'month', header: 'Month' },
    {
      key: 'total',
      header: 'Total',
      render: (v) => <span className="tabular-nums font-medium">{formatPkr(v.total)}</span>,
    },
    {
      key: 'paidAmount',
      header: 'Paid',
      render: (v) => <span className="tabular-nums">{formatPkr(v.paidAmount)}</span>,
    },
    {
      key: 'balance',
      header: 'Balance',
      render: (v) => (
        <span className="tabular-nums font-semibold">
          {formatPkr(Math.max(0, v.total - v.paidAmount))}
        </span>
      ),
    },
    { key: 'dueDate', header: 'Due Date', render: (v) => formatDate(v.dueDate) },
    { key: 'status', header: 'Status', render: (v) => <StatusBadge status={v.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (v) => (
        <div className="flex items-center gap-1">
          {v.status !== 'paid' && v.status !== 'cancelled' && (
            <button
              type="button"
              onClick={() => openPayModal(v)}
              className="rounded-lg bg-primary-container px-2.5 py-1 text-label-md text-white hover:opacity-90"
            >
              Pay
            </button>
          )}
          <button
            type="button"
            onClick={() => openAuthorizedPdf(`/fees/vouchers/${v._id}/pdf`, showToast)}
            className="rounded-lg px-2.5 py-1 text-label-md text-primary-container hover:bg-surface-container-high"
          >
            PDF
          </button>
        </div>
      ),
    },
  ];

  const paymentColumns = [
    {
      key: 'student',
      header: 'Student',
      render: (p) => (
        <div>
          <p className="font-medium text-on-surface">{p.studentId?.fullName || '—'}</p>
          <p className="font-mono text-body-sm text-on-surface-variant">
            {p.studentId?.rollNo || ''}
          </p>
        </div>
      ),
    },
    {
      key: 'voucher',
      header: 'Voucher #',
      render: (p) => <span className="font-mono text-[13px]">{p.voucherId?.voucherNo || '—'}</span>,
    },
    {
      key: 'amount',
      header: 'Amount',
      render: (p) => <span className="tabular-nums font-semibold">{formatPkr(p.amount)}</span>,
    },
    {
      key: 'method',
      header: 'Method',
      render: (p) => <span className="uppercase text-label-md">{p.method}</span>,
    },
    {
      key: 'transactionId',
      header: 'Transaction ID',
      render: (p) => <span className="font-mono text-body-sm">{p.transactionId || '—'}</span>,
    },
    { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (p) =>
        p.status === 'pending' ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleApprovePayment(p._id)}
              className="rounded-lg bg-secondary px-2.5 py-1 text-label-md text-white hover:opacity-90"
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => {
                setRejectTarget(p);
                setRejectReason('');
              }}
              className="rounded-lg px-2.5 py-1 text-label-md text-error hover:bg-error-container/50"
            >
              Reject
            </button>
          </div>
        ) : (
          <span className="text-body-sm text-on-surface-variant">
            {p.rejectReason ? p.rejectReason : formatDate(p.reviewedAt)}
          </span>
        ),
    },
  ];

  const receiptColumns = [
    {
      key: 'receiptNo',
      header: 'Receipt #',
      render: (r) => (
        <span className="font-mono text-[13px] font-semibold text-secondary">{r.receiptNo}</span>
      ),
    },
    {
      key: 'voucher',
      header: 'Voucher #',
      render: (r) => <span className="font-mono text-[13px]">{r.voucherId?.voucherNo || '—'}</span>,
    },
    {
      key: 'student',
      header: 'Student',
      render: (r) => r.voucherId?.studentId?.fullName || '—',
    },
    {
      key: 'amount',
      header: 'Amount Paid',
      render: (r) => <span className="tabular-nums font-semibold">{formatPkr(r.amount)}</span>,
    },
    {
      key: 'method',
      header: 'Method',
      render: (r) => <span className="uppercase text-label-md">{r.paymentId?.method || '—'}</span>,
    },
    { key: 'issuedAt', header: 'Issued', render: (r) => formatDate(r.issuedAt) },
    {
      key: 'actions',
      header: 'PDF',
      render: (r) => (
        <button
          type="button"
          onClick={() => openAuthorizedPdf(`/fees/receipts/${r._id}/pdf`, showToast)}
          className="rounded-lg px-2.5 py-1 text-label-md text-primary-container hover:bg-surface-container-high"
        >
          Download PDF
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
            Billing &amp; Ledger
          </p>
          <h2 className="font-headline-lg text-headline-lg text-on-surface">Fees &amp; Vouchers</h2>
        </div>

        <button
          type="button"
          onClick={handleGenerateVouchers}
          disabled={generating}
          className="inline-flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2.5 text-label-lg font-medium text-white hover:opacity-90 disabled:opacity-60"
        >
          <span className="material-symbols-outlined text-[18px]">receipt_long</span>
          {generating ? 'Generating...' : 'Generate Vouchers'}
        </button>
      </div>

      <div className="inline-flex rounded-xl bg-surface-container-lowest p-1 shadow-sm">
        {['vouchers', 'payments', 'receipts'].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTab(t);
              setPage(1);
            }}
            className={`rounded-lg px-4 py-2 text-label-lg capitalize transition-colors ${
              tab === t
                ? 'bg-primary-container font-semibold text-white'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'vouchers' && overdueOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-error/25 bg-error/5 px-4 py-3">
          <div className="text-body-md font-medium text-error">
            Total Overdue Amount: <span className="font-bold tabular-nums">{formatPkr(vouchersQuery.data?.totalOverdue || 0)}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setOverdueOnly(false);
              setMonthFilter(getCurrentMonth());
              setSearchParams({});
              setPage(1);
            }}
            className="text-label-md font-medium text-primary-container hover:underline"
          >
            Clear Overdue Filter
          </button>
        </div>
      )}

      {tab === 'vouchers' && (
        <DataTable
          columns={
            overdueOnly
              ? [
                  { key: 'rollNo', header: 'Roll No', render: (v) => v.studentId?.rollNo || '—' },
                  { key: 'student', header: 'Student', render: (v) => v.studentId?.fullName || '—' },
                  { key: 'parentName', header: 'Parent Name', render: (v) => v.studentId?.parentName || '—' },
                  {
                    key: 'parentPhone',
                    header: 'Parent Phone',
                    render: (v) =>
                      v.studentId?.parentPhone ? (
                        <a href={`tel:${v.studentId.parentPhone}`} className="text-primary-container hover:underline">
                          {v.studentId.parentPhone}
                        </a>
                      ) : (
                        '—'
                      ),
                  },
                  {
                    key: 'studentPhone',
                    header: 'Student Phone',
                    render: (v) =>
                      v.studentId?.phone ? (
                        <a href={`tel:${v.studentId.phone}`} className="text-primary-container hover:underline">
                          {v.studentId.phone}
                        </a>
                      ) : (
                        '—'
                      ),
                  },
                  {
                    key: 'balance',
                    header: 'Balance',
                    render: (v) => (
                      <span className="font-semibold text-error tabular-nums">
                        {formatPkr(v.balance ?? Math.max(0, (v.total || 0) - (v.paidAmount || 0)))}
                      </span>
                    ),
                  },
                  {
                    key: 'daysOverdue',
                    header: 'Days Overdue',
                    render: (v) => (
                      <span className="rounded-full bg-error/10 px-2.5 py-0.5 text-[12px] font-semibold text-error">
                        {v.daysOverdue || 0}d
                      </span>
                    ),
                  },
                  voucherColumns[voucherColumns.length - 1],
                ]
              : voucherColumns
          }
          rows={vouchersQuery.data?.items || []}
          isLoading={vouchersQuery.isLoading}
          isError={vouchersQuery.isError}
          onRetry={() => vouchersQuery.refetch()}
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Search voucher #, student name, or roll no..."
          filterSlot={
            <>
              <input
                type="month"
                value={monthFilter}
                onChange={(e) => {
                  setMonthFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-outline-variant bg-white px-3 py-2 text-body-md text-on-surface"
              />
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-outline-variant bg-white px-3 py-2 text-body-md text-on-surface"
              >
                <option value="">All Statuses</option>
                <option value="unpaid">Unpaid</option>
                <option value="partial">Partial</option>
                <option value="paid">Paid</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  const next = !overdueOnly;
                  setOverdueOnly(next);
                  setSearchParams(next ? { overdue: 'true' } : {});
                  setPage(1);
                }}
                className={`rounded-lg border px-3 py-2 text-label-md font-medium ${
                  overdueOnly
                    ? 'border-error bg-error text-white'
                    : 'border-outline-variant bg-white text-on-surface hover:bg-surface-container-high'
                }`}
              >
                Overdue
              </button>
              <select
                value={batchFilter}
                onChange={(e) => {
                  setBatchFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-outline-variant bg-white px-3 py-2 text-body-md text-on-surface"
              >
                <option value="">All Batches</option>
                {(batchesQuery.data?.items || []).map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </>
          }
          page={vouchersQuery.data?.meta?.page || 1}
          totalPages={vouchersQuery.data?.meta?.totalPages || 1}
          totalItems={vouchersQuery.data?.meta?.total || 0}
          onPageChange={setPage}
          emptyIcon="payments"
          emptyTitle="No vouchers found for this filter"
        />
      )}

      {tab === 'payments' && (
        <DataTable
          columns={paymentColumns}
          rows={paymentsQuery.data?.items || []}
          isLoading={paymentsQuery.isLoading}
          isError={paymentsQuery.isError}
          onRetry={() => paymentsQuery.refetch()}
          filterSlot={
            <select
              value={paymentStatusFilter}
              onChange={(e) => {
                setPaymentStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-outline-variant bg-white px-3 py-2 text-body-md text-on-surface"
            >
              <option value="pending">Pending Approval</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="">All Payments</option>
            </select>
          }
          page={paymentsQuery.data?.meta?.page || 1}
          totalPages={paymentsQuery.data?.meta?.totalPages || 1}
          totalItems={paymentsQuery.data?.meta?.total || 0}
          onPageChange={setPage}
          emptyIcon="pending_actions"
          emptyTitle="No payments found"
        />
      )}

      {tab === 'receipts' && (
        <DataTable
          columns={receiptColumns}
          rows={receiptsQuery.data?.items || []}
          isLoading={receiptsQuery.isLoading}
          isError={receiptsQuery.isError}
          onRetry={() => receiptsQuery.refetch()}
          page={receiptsQuery.data?.meta?.page || 1}
          totalPages={receiptsQuery.data?.meta?.totalPages || 1}
          totalItems={receiptsQuery.data?.meta?.total || 0}
          onPageChange={setPage}
          emptyIcon="receipt"
          emptyTitle="No receipts issued yet"
        />
      )}

      {/* Record Payment Modal */}
      <Modal
        isOpen={Boolean(payVoucher)}
        onClose={() => setPayVoucher(null)}
        title={`Record Payment — ${payVoucher?.voucherNo || ''}`}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div className="rounded-xl bg-surface-container-low p-3 text-body-sm text-on-surface">
            Student: <strong>{payVoucher?.studentId?.fullName}</strong> · Remaining Balance:{' '}
            <strong className="tabular-nums">
              {formatPkr((payVoucher?.total || 0) - (payVoucher?.paidAmount || 0))}
            </strong>
          </div>

          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Amount (PKR)</label>
            <input
              type="number"
              min="1"
              max={Math.max(1, (payVoucher?.total || 0) - (payVoucher?.paidAmount || 0))}
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Method</label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              className={inputCls}
            >
              <option value="cash">Cash</option>
              <option value="bank">Bank Transfer</option>
              <option value="jazzcash">JazzCash</option>
              <option value="easypaisa">Easypaisa</option>
            </select>
          </div>

          {payMethod !== 'cash' && (
            <div>
              <label className="mb-1 block text-label-md text-on-surface-variant">
                Transaction ID (required)
              </label>
              <input
                type="text"
                required
                value={payTxId}
                onChange={(e) => setPayTxId(e.target.value)}
                className={inputCls}
              />
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPayVoucher(null)}
              className="rounded-lg border border-outline-variant bg-white px-4 py-2 text-label-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={paying}
              className="rounded-lg bg-primary-container px-4 py-2 text-label-lg font-medium text-white disabled:opacity-60"
            >
              {paying ? 'Recording...' : 'Confirm Payment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reject Payment Modal */}
      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Payment"
      >
        <form onSubmit={handleRejectPayment} className="space-y-4">
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">
              Rejection Reason (required)
            </label>
            <textarea
              rows={3}
              required
              minLength={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="rounded-lg border border-outline-variant bg-white px-4 py-2 text-label-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-error px-4 py-2 text-label-lg font-medium text-white"
            >
              Reject Payment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
