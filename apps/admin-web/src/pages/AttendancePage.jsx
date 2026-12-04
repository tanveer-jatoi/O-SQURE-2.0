import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { DataTable } from '../components/DataTable.jsx';
import { Modal } from '../components/Modal.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

function getTodayKarachi() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function formatTime(dt) {
  if (!dt) return '—';
  return new Date(dt).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Karachi',
  });
}

export function AttendancePage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [date, setDate] = useState(getTodayKarachi);
  const [type, setType] = useState('student');
  const [correcting, setCorrecting] = useState(null);
  const [nextStatus, setNextStatus] = useState('present');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const listQuery = useQuery({
    queryKey: ['attendance', date, type],
    queryFn: () => apiFetch(`/attendance?date=${date}&type=${type}`),
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });

  const weekQuery = useQuery({
    queryKey: ['attendance-week', date, type],
    queryFn: () => apiFetch(`/attendance/week?date=${date}&type=${type}`),
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });

  function openCorrection(rec) {
    setCorrecting(rec);
    setNextStatus(rec.status);
    setReason(rec.correctionReason || '');
  }

  async function handleSaveCorrection(e) {
    e.preventDefault();
    if (!correcting || reason.trim().length < 3) {
      showToast('Correction reason is required (min 3 characters).');
      return;
    }
    setSaving(true);
    try {
      await apiFetch(`/attendance/${correcting._id}`, {
        method: 'PATCH',
        body: { status: nextStatus, correctionReason: reason.trim() },
      });
      showToast('Attendance updated.');
      setCorrecting(null);
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-week'] });
    } catch (err) {
      showToast(err.message || 'Unable to update attendance.');
    } finally {
      setSaving(false);
    }
  }

  const columns = [
    {
      key: 'code',
      header: type === 'student' ? 'Roll No' : 'Employee ID',
      render: (r) => (
        <span className="font-mono text-[13px] font-semibold text-primary-container">
          {r.person?.code || '—'}
        </span>
      ),
    },
    {
      key: 'fullName',
      header: 'Name',
      render: (r) => <span className="font-medium">{r.person?.fullName || '—'}</span>,
    },
    {
      key: 'checkInAt',
      header: 'Check-In',
      render: (r) => <span className="tabular-nums">{formatTime(r.checkInAt)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) =>
        r.status === 'late' ? (
          <div className="inline-flex items-center gap-1.5">
            <StatusBadge status="present" label="Present" />
            <StatusBadge status="late" label="Late" />
          </div>
        ) : (
          <StatusBadge status={r.status} />
        ),
    },
    {
      key: 'source',
      header: 'Source',
      render: (r) => <span className="capitalize text-on-surface-variant">{r.source}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <button
          type="button"
          onClick={() => openCorrection(r)}
          className="rounded-lg px-2.5 py-1 text-label-md text-primary-container hover:bg-surface-container-high"
        >
          Correct
        </button>
      ),
    },
  ];

  const weekData = weekQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
            Gate &amp; Register
          </p>
          <h2 className="font-headline-lg text-headline-lg text-on-surface">Attendance</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-lg border border-outline-variant bg-white px-3 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none"
          />
          <Link
            to="/gate"
            className="inline-flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2.5 text-label-lg font-medium text-white hover:opacity-90"
          >
            <span className="material-symbols-outlined text-[18px]">qr_code_scanner</span>
            Open Gate Screen
          </Link>
        </div>
      </div>

      {/* Tabs: Students / Teachers */}
      <div className="inline-flex rounded-xl bg-surface-container-lowest p-1 shadow-sm">
        {[
          { key: 'student', label: 'Students' },
          { key: 'teacher', label: 'Teachers' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setType(t.key)}
            className={`rounded-lg px-4 py-2 text-label-lg transition-colors ${
              type === t.key
                ? 'bg-primary-container font-semibold text-white'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Week View Strip (Mon to Sun) */}
      <div className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-headline-md text-headline-md text-on-surface">
              Week View ({type === 'student' ? 'Students' : 'Teachers'})
            </h3>
            {weekData && (
              <p className="text-body-sm text-on-surface-variant tabular-nums">
                Present {weekData.totals.present} · Absent {weekData.totals.absent} · Leave{' '}
                {weekData.totals.leave}
              </p>
            )}
          </div>
          <div className="flex items-center gap-4 text-label-md text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#1f4fd8]" />
              Present
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ef4444]" />
              Absent
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-outline-variant" />
              Off / Leave
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {(weekData?.days || []).map((day) => (
            <button
              key={day.date}
              type="button"
              onClick={() => setDate(day.date)}
              className={`rounded-xl border p-3 text-left transition-colors ${
                day.date === date
                  ? 'border-primary-container bg-surface-container-low'
                  : 'border-outline-variant/60 bg-white hover:bg-surface-container-low/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-label-md font-semibold text-on-surface">{day.dayLabel}</span>
                <span className="text-body-sm text-on-surface-variant tabular-nums">
                  {day.date.slice(5)}
                </span>
              </div>

              {day.isOffDay ? (
                <p className="mt-3 rounded-full bg-surface-container px-2 py-0.5 text-center text-label-sm text-on-surface-variant">
                  Off
                </p>
              ) : (
                <div className="mt-2.5 space-y-1">
                  <div className="flex items-center justify-between text-body-sm tabular-nums">
                    <span className="font-semibold text-[#1f4fd8]">{day.present} P</span>
                    <span className="font-semibold text-[#ef4444]">{day.absent} A</span>
                  </div>
                  {day.late > 0 && (
                    <span className="inline-block rounded-full bg-tertiary-fixed px-2 py-0.5 text-[10px] font-semibold text-on-tertiary-fixed-variant">
                      {day.late} Late
                    </span>
                  )}
                  <p className="text-label-sm text-on-surface-variant tabular-nums">
                    {day.percentage}%
                  </p>
                </div>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Daily Attendance List */}
      <DataTable
        columns={columns}
        rows={listQuery.data?.items || []}
        isLoading={listQuery.isLoading}
        isError={listQuery.isError}
        onRetry={() => listQuery.refetch()}
        emptyIcon="event_available"
        emptyTitle="No attendance records for this date"
      />

      {/* Correction Modal */}
      <Modal
        isOpen={Boolean(correcting)}
        onClose={() => setCorrecting(null)}
        title={`Correct Attendance — ${correcting?.person?.fullName || ''}`}
      >
        <form onSubmit={handleSaveCorrection} className="space-y-4">
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Status</label>
            <select
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              className="w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2 text-body-md text-on-surface"
            >
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="absent">Absent</option>
              <option value="leave">Leave (Approved)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">
              Correction Reason (required)
            </label>
            <textarea
              rows={3}
              required
              minLength={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this record is being corrected..."
              className="w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2 text-body-md text-on-surface"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCorrecting(null)}
              className="rounded-lg border border-outline-variant bg-white px-4 py-2 text-label-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-primary-container px-4 py-2 text-label-lg font-medium text-white disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Correction'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
