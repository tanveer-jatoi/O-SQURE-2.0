import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatPkr } from '../lib/formatters.js';
import { Modal } from '../components/Modal.jsx';

function getKarachiGreeting(firstName) {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hour12: false,
      timeZone: 'Asia/Karachi',
    }).format(new Date())
  );
  const salutation =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return `${salutation}, ${firstName}`;
}

function getTodayFormatted() {
  return new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Karachi',
  });
}

function formatCompactPkr(amount) {
  const num = Number(amount) || 0;
  if (num >= 100000) {
    const lakh = (num / 100000).toFixed(1).replace(/\.0$/, '');
    return `Rs. ${lakh} lakh`;
  }
  return formatPkr(num);
}

function WeekAttendanceStrip({ title, strip }) {
  const days = strip?.days || [];
  const totals = strip?.totals || { present: 0, absent: 0 };

  return (
    <div className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-headline-md text-headline-md text-on-surface">{title}</h3>
          <p className="text-body-sm text-on-surface-variant tabular-nums">
            Present {totals.present.toLocaleString('en-PK')} · Absent{' '}
            {totals.absent.toLocaleString('en-PK')}
          </p>
        </div>
        <div className="flex items-center gap-3 text-label-md text-on-surface-variant">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#1f4fd8]" />
            Present
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#ef4444]" />
            Absent
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        {days.map((day) => (
          <div
            key={day.date}
            className="rounded-xl border border-outline-variant/60 bg-surface-container-low/40 p-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-label-md font-semibold text-on-surface">{day.dayLabel}</span>
              <span className="text-[11px] text-on-surface-variant tabular-nums">
                {day.percentage}%
              </span>
            </div>

            {day.isOffDay ? (
              <p className="mt-3 rounded-full bg-surface-container px-2 py-0.5 text-center text-label-sm text-on-surface-variant">
                Off
              </p>
            ) : (
              <div className="mt-2.5 space-y-1 text-body-sm tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#1f4fd8]">{day.present} P</span>
                  <span className="font-semibold text-[#ef4444]">{day.absent} A</span>
                </div>
                {day.late > 0 && (
                  <span className="inline-block rounded-full bg-tertiary-fixed px-2 py-0.5 text-[10px] font-semibold text-on-tertiary-fixed-variant">
                    {day.late} Late
                  </span>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [reviewTarget, setReviewTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const summaryQuery = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => apiFetch('/dashboard/summary'),
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });

  const firstName = (user?.fullName || 'Admin').split(' ')[0];

  async function handleApprove() {
    if (!reviewTarget) return;
    setSubmitting(true);
    try {
      await apiFetch(`/fees/payments/${reviewTarget._id}/approve`, { method: 'POST' });
      showToast('Payment approved and receipt issued.');
      setReviewTarget(null);
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    } catch (err) {
      showToast(err.message || 'Unable to approve payment.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReject() {
    if (!reviewTarget || rejectReason.trim().length < 3) {
      showToast('Please enter a rejection reason.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/fees/payments/${reviewTarget._id}/reject`, {
        method: 'POST',
        body: { rejectReason: rejectReason.trim() },
      });
      showToast('Payment rejected.');
      setReviewTarget(null);
      setRejectReason('');
      setShowRejectInput(false);
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    } catch (err) {
      showToast(err.message || 'Unable to reject payment.');
    } finally {
      setSubmitting(false);
    }
  }

  if (summaryQuery.isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-gutter md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-36 animate-pulse rounded-2xl bg-surface-container-lowest p-6" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-2xl bg-surface-container-lowest p-6" />
      </div>
    );
  }

  if (summaryQuery.isError) {
    return (
      <div className="rounded-2xl bg-surface-container-lowest p-8 text-center shadow-sm">
        <p className="text-body-md text-error">
          {summaryQuery.error?.message || 'Unable to load dashboard.'}
        </p>
        <button
          type="button"
          onClick={() => summaryQuery.refetch()}
          className="mt-4 rounded-lg bg-primary-container px-4 py-2 text-label-lg text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  const data = summaryQuery.data;
  const changeSign = data.todayCollection.changePercent >= 0 ? '+' : '';

  return (
    <div className="flex w-full flex-col">
      {/* Header Greeting & Date */}
      <div className="mb-space-xl flex flex-col justify-between gap-space-md sm:flex-row sm:items-end">
        <div>
          <p className="mb-space-xs font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
            Osqure Overview
          </p>
          <h2 className="font-headline-lg text-headline-lg text-on-surface">
            {getKarachiGreeting(firstName)}
          </h2>
        </div>

        <div className="flex items-center gap-space-sm rounded-xl bg-surface-container-lowest px-space-md py-space-sm shadow-sm">
          <span className="material-symbols-outlined text-[18px] text-primary-container">
            calendar_today
          </span>
          <span className="font-label-lg text-label-lg text-on-surface">{getTodayFormatted()}</span>
        </div>
      </div>

      {/* 4 KPI Stat Cards */}
      <div className="grid grid-cols-1 gap-gutter md:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col justify-between rounded-2xl bg-surface-container-lowest p-space-lg shadow-sm transition-shadow hover:shadow-md">
          <div className="mb-space-md flex items-center justify-between">
            <span className="font-label-md text-label-md text-on-surface-variant">
              Today&apos;s Collection
            </span>
            <span className="material-symbols-outlined text-[20px] text-primary-container">
              payments
            </span>
          </div>
          <div>
            <div className="mb-space-sm font-display-lg text-display-lg text-on-surface tabular-nums">
              {formatPkr(data.todayCollection.amount)}
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-label-md text-label-md ${
                data.todayCollection.changePercent >= 0
                  ? 'bg-secondary-container/50 text-secondary'
                  : 'bg-error-container text-on-error-container'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]">
                {data.todayCollection.changePercent >= 0 ? 'trending_up' : 'trending_down'}
              </span>
              {changeSign}
              {data.todayCollection.changePercent}% vs yesterday
            </span>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl bg-surface-container-lowest p-space-lg shadow-sm transition-shadow hover:shadow-md">
          <div className="mb-space-md flex items-center justify-between">
            <span className="font-label-md text-label-md text-on-surface-variant">
              Pending Approvals
            </span>
            <span className="material-symbols-outlined text-[20px] text-tertiary-container">
              pending_actions
            </span>
          </div>
          <div>
            <div className="mb-space-sm font-display-lg text-display-lg text-on-surface tabular-nums">
              {data.pendingApprovalsCount}{' '}
              <span className="font-headline-md text-headline-md text-on-surface-variant">
                payments
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-tertiary-fixed px-2.5 py-1 font-label-md text-label-md text-on-tertiary-fixed-variant">
              <span className="h-1.5 w-1.5 rounded-full bg-tertiary-container" />
              Awaiting verification
            </span>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl bg-surface-container-lowest p-space-lg shadow-sm transition-shadow hover:shadow-md">
          <div className="mb-space-md flex items-center justify-between">
            <span className="font-label-md text-label-md text-on-surface-variant">
              Today&apos;s Attendance
            </span>
            <span className="material-symbols-outlined text-[20px] text-primary-container">
              how_to_reg
            </span>
          </div>
          <div>
            <div className="mb-space-sm font-display-lg text-display-lg text-on-surface tabular-nums">
              {data.todayAttendance.present}{' '}
              <span className="font-body-lg text-body-lg text-on-surface-variant">
                of {data.todayAttendance.total}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
              <div
                className="h-full rounded-full bg-primary-container transition-all duration-500"
                style={{ width: `${Math.min(100, data.todayAttendance.percentage)}%` }}
              />
            </div>
          </div>
        </div>

        <Link
          to="/fees?overdue=true"
          className="flex flex-col justify-between rounded-2xl bg-surface-container-lowest p-space-lg shadow-sm transition-shadow hover:shadow-md cursor-pointer"
        >
          <div className="mb-space-md flex items-center justify-between">
            <span className="font-label-md text-label-md text-on-surface-variant">
              Overdue Fees
            </span>
            <span className="material-symbols-outlined text-[20px] text-error">warning</span>
          </div>
          <div>
            <div className="mb-space-sm font-display-lg text-display-lg text-error tabular-nums">
              {formatCompactPkr(data.overdueFees.amount)}
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#ffd6c0] bg-[#ffe8dc] px-2.5 py-1 font-label-md text-label-md text-[#9a3412]">
              <span className="material-symbols-outlined text-[14px] text-[#ea580c]">schedule</span>
              {data.overdueFees.studentCount} students overdue
            </span>
          </div>
        </Link>
      </div>

      {/* 7-Day Collection Chart + Pending Approvals */}
      <div className="mt-space-xl grid grid-cols-1 gap-gutter lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl bg-surface-container-lowest p-space-lg shadow-sm lg:col-span-7">
          <div className="mb-space-lg flex items-start justify-between">
            <div>
              <h3 className="font-headline-md text-headline-md text-on-surface">
                7-Day Collection
              </h3>
              <p className="mt-space-xs font-body-sm text-body-sm text-on-surface-variant">
                Daily tuition &amp; fee receipts (PKR)
              </p>
            </div>
            <div className="text-right">
              <div className="font-headline-md text-headline-md text-on-surface tabular-nums">
                {formatPkr(data.weekCollectionTotal)}
              </div>
              <span className="font-label-sm text-label-sm text-secondary">Last 7 days</span>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.sevenDayCollection} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#ebe7f8" />
                <XAxis
                  dataKey="dayLabel"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#4a5370', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#4a5370', fontSize: 11 }}
                  tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)}
                />
                <Tooltip
                  formatter={(value) => [formatPkr(value), 'Collected']}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #cdd5ea',
                    fontSize: '13px',
                  }}
                />
                <Bar dataKey="amount" fill="#1f4fd8" radius={[8, 8, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="flex flex-col rounded-2xl bg-surface-container-lowest p-space-lg shadow-sm lg:col-span-5">
          <div className="mb-space-md flex items-center justify-between">
            <h3 className="font-headline-md text-headline-md text-on-surface">
              Pending Payment Approvals
            </h3>
            <Link
              to="/fees"
              className="font-label-md text-label-md text-primary-container hover:text-primary"
            >
              View all
            </Link>
          </div>

          {data.pendingPayments.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <span className="material-symbols-outlined text-[36px] text-secondary">
                check_circle
              </span>
              <p className="mt-2 text-body-md text-on-surface-variant">
                No pending payments awaiting verification.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-space-sm">
              {data.pendingPayments.map((p) => (
                <div
                  key={p._id}
                  className="flex items-center justify-between gap-space-sm rounded-xl bg-surface-container-low/60 p-space-sm transition-colors hover:bg-surface-container-low"
                >
                  <div className="flex min-w-0 items-center gap-space-sm">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-container-high font-label-md text-label-md text-on-surface">
                      {p.studentInitials}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-label-lg text-label-lg text-on-surface">
                        {p.studentName}
                      </p>
                      <p className="font-mono text-body-sm text-on-surface-variant">
                        {p.voucherNo}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-space-sm">
                    <div className="text-right">
                      <p className="font-label-lg text-label-lg text-on-surface tabular-nums">
                        {formatPkr(p.amount)}
                      </p>
                      <span className="inline-block rounded-full bg-primary-fixed px-2 py-0.5 font-label-sm text-label-sm uppercase text-on-primary-fixed-variant">
                        {p.method}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReviewTarget(p);
                        setShowRejectInput(false);
                        setRejectReason('');
                      }}
                      className="rounded-lg bg-primary-container px-3 py-1.5 font-label-sm text-label-sm text-on-primary hover:bg-primary"
                    >
                      Review
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick Actions + Recent Activity */}
      <div className="mt-space-xl grid grid-cols-1 gap-gutter lg:grid-cols-12">
        <div className="rounded-2xl bg-surface-container-lowest p-space-lg shadow-sm lg:col-span-5">
          <h3 className="font-headline-md text-headline-md text-on-surface">Quick Actions</h3>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1">
            <Link
              to="/students"
              className="flex items-center gap-3 rounded-xl border border-outline-variant/60 bg-surface-container-low/40 px-4 py-3 font-label-lg text-on-surface transition-colors hover:bg-surface-container-low"
            >
              <span className="material-symbols-outlined text-primary-container">person_add</span>
              <span>Add Student</span>
            </Link>
            <Link
              to="/fees"
              className="flex items-center gap-3 rounded-xl border border-outline-variant/60 bg-surface-container-low/40 px-4 py-3 font-label-lg text-on-surface transition-colors hover:bg-surface-container-low"
            >
              <span className="material-symbols-outlined text-primary-container">receipt_long</span>
              <span>Generate Vouchers</span>
            </Link>
            <Link
              to="/announcements"
              className="flex items-center gap-3 rounded-xl border border-outline-variant/60 bg-surface-container-low/40 px-4 py-3 font-label-lg text-on-surface transition-colors hover:bg-surface-container-low"
            >
              <span className="material-symbols-outlined text-tertiary-container">campaign</span>
              <span>Create Announcement</span>
            </Link>
          </div>
        </div>

        <div className="rounded-2xl bg-surface-container-lowest p-space-lg shadow-sm lg:col-span-7">
          <h3 className="font-headline-md text-headline-md text-on-surface">Recent Activity</h3>
          {data.recentActivity.length === 0 ? (
            <p className="mt-4 text-body-md text-on-surface-variant">No recent activity logged.</p>
          ) : (
            <div className="mt-4 divide-y divide-outline-variant/50">
              {data.recentActivity.map((item) => (
                <div key={item._id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined rounded-lg bg-surface-container-low p-2 text-[18px] text-primary-container">
                      {item.icon}
                    </span>
                    <span className="text-body-md text-on-surface">{item.text}</span>
                  </div>
                  <span className="shrink-0 text-body-sm text-on-surface-variant tabular-nums">
                    {item.time}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* This Week's Attendance: Students & Teachers */}
      <div className="mt-space-xl grid grid-cols-1 gap-gutter xl:grid-cols-2">
        <WeekAttendanceStrip
          title="This Week's Attendance — Students"
          strip={data.weekAttendance.students}
        />
        <WeekAttendanceStrip
          title="This Week's Attendance — Teachers"
          strip={data.weekAttendance.teachers}
        />
      </div>

      {/* Review Pending Payment Modal */}
      <Modal
        isOpen={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title="Review Payment"
      >
        {reviewTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-surface-container-low p-4 text-body-md">
              <p>
                Student: <strong>{reviewTarget.studentName}</strong>
              </p>
              <p className="mt-1">
                Voucher: <strong className="font-mono">{reviewTarget.voucherNo}</strong>
              </p>
              <p className="mt-1">
                Amount: <strong className="tabular-nums">{formatPkr(reviewTarget.amount)}</strong> (
                <span className="uppercase">{reviewTarget.method}</span>)
              </p>
              <p className="mt-1">
                Transaction ID: <strong className="font-mono">{reviewTarget.transactionId}</strong>
              </p>
            </div>

            {showRejectInput && (
              <div>
                <label className="mb-1 block text-label-md text-on-surface-variant">
                  Rejection Reason
                </label>
                <textarea
                  rows={2}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Enter reason for rejection..."
                  className="w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2 text-body-md text-on-surface"
                />
              </div>
            )}

            <div className="flex justify-end gap-2">
              {!showRejectInput ? (
                <>
                  <button
                    type="button"
                    onClick={() => setShowRejectInput(true)}
                    disabled={submitting}
                    className="rounded-lg border border-error/40 px-4 py-2 text-label-lg text-error hover:bg-error-container/40"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={handleApprove}
                    disabled={submitting}
                    className="rounded-lg bg-primary-container px-4 py-2 text-label-lg font-medium text-white hover:opacity-90 disabled:opacity-60"
                  >
                    {submitting ? 'Approving...' : 'Approve'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setShowRejectInput(false)}
                    className="rounded-lg border border-outline-variant bg-white px-4 py-2 text-label-lg"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleReject}
                    disabled={submitting}
                    className="rounded-lg bg-error px-4 py-2 text-label-lg font-medium text-white"
                  >
                    Confirm Reject
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
