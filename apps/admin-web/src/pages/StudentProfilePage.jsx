import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api.js';
import { formatDate, formatPkr } from '../lib/formatters.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { AppLoginCard } from '../components/AppLoginCard.jsx';
import { QrCardPrintModal } from '../components/QrCardPrintModal.jsx';

export function StudentProfilePage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [qrOpen, setQrOpen] = useState(false);

  const profileQuery = useQuery({
    queryKey: ['student', id],
    queryFn: () => apiFetch(`/students/${id}`),
  });

  if (profileQuery.isLoading) {
    return (
      <div className="space-y-4 rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
        <div className="h-6 w-48 animate-pulse rounded bg-surface-container" />
        <div className="h-24 w-full animate-pulse rounded bg-surface-container" />
      </div>
    );
  }

  if (profileQuery.isError || !profileQuery.data?.student) {
    return (
      <div className="rounded-2xl bg-surface-container-lowest p-8 text-center shadow-sm">
        <p className="text-body-md text-error">
          {profileQuery.error?.message || 'Student not found.'}
        </p>
        <Link
          to="/students"
          className="mt-4 inline-block rounded-lg bg-primary-container px-4 py-2 text-label-lg text-white"
        >
          Back to Students
        </Link>
      </div>
    );
  }

  const { student, enrollments = [], vouchers = [], appLogin = { exists: false } } = profileQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to="/students"
            className="inline-flex items-center gap-1 text-label-md text-primary-container hover:underline"
          >
            <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            Back to Students
          </Link>
          <div className="mt-1 flex items-center gap-3">
            <h2 className="font-headline-lg text-headline-lg text-on-surface">
              {student.fullName}
            </h2>
            <StatusBadge status={student.status} />
          </div>
          <p className="font-mono text-body-md text-on-surface-variant">{student.rollNo}</p>
        </div>

        <button
          type="button"
          onClick={() => setQrOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2.5 text-label-lg font-medium text-white hover:opacity-90"
        >
          <span className="material-symbols-outlined text-[18px]">qr_code_2</span>
          Print QR Card
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm lg:col-span-2">
          <h3 className="font-headline-md text-headline-md text-on-surface">Student Details</h3>
          <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-label-md text-on-surface-variant">Parent Name</dt>
              <dd className="mt-0.5 text-body-md font-medium text-on-surface">
                {student.parentName}
              </dd>
            </div>
            <div>
              <dt className="text-label-md text-on-surface-variant">Phone</dt>
              <dd className="mt-0.5 text-body-md font-medium text-on-surface">{student.phone}</dd>
            </div>
            <div>
              <dt className="text-label-md text-on-surface-variant">Email</dt>
              <dd className="mt-0.5 text-body-md text-on-surface">{student.email || '—'}</dd>
            </div>
            <div>
              <dt className="text-label-md text-on-surface-variant">Date of Birth</dt>
              <dd className="mt-0.5 text-body-md text-on-surface">{formatDate(student.dob)}</dd>
            </div>
            <div>
              <dt className="text-label-md text-on-surface-variant">Gender</dt>
              <dd className="mt-0.5 text-body-md capitalize text-on-surface">{student.gender}</dd>
            </div>
            <div>
              <dt className="text-label-md text-on-surface-variant">Joined</dt>
              <dd className="mt-0.5 text-body-md text-on-surface">
                {formatDate(student.joinedAt)}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-label-md text-on-surface-variant">Address</dt>
              <dd className="mt-0.5 text-body-md text-on-surface">{student.address || '—'}</dd>
            </div>
          </dl>
        </div>

        <div className="space-y-6">
          <div className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
            <h3 className="font-headline-md text-headline-md text-on-surface">Discount</h3>
            <p className="mt-3 text-body-md font-medium text-on-surface">
              {student.discount?.type === 'none' || !student.discount?.type
                ? 'No discount'
                : student.discount.type === 'percent'
                  ? `${student.discount.value}% off`
                  : `${formatPkr(student.discount.value)} off`}
            </p>
            {student.discount?.reason && (
              <p className="mt-1 text-body-sm text-on-surface-variant">{student.discount.reason}</p>
            )}
          </div>

          <AppLoginCard
            entityType="student"
            entityId={id}
            loginLabel="Roll No ID"
            loginCode={student.rollNo}
            appLogin={appLogin}
            onUpdated={() => queryClient.invalidateQueries({ queryKey: ['student', id] })}
          />
        </div>
      </div>

      <div className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
        <h3 className="font-headline-md text-headline-md text-on-surface">Enrollments</h3>
        {enrollments.length === 0 ? (
          <p className="mt-3 text-body-md text-on-surface-variant">No enrollments yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-[14px]">
              <thead className="bg-surface-container-low text-label-md uppercase text-on-surface-variant">
                <tr>
                  <th className="px-4 py-2.5">Batch</th>
                  <th className="px-4 py-2.5">Course</th>
                  <th className="px-4 py-2.5">Monthly Fee</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/50">
                {enrollments.map((enr) => (
                  <tr key={enr._id}>
                    <td className="px-4 py-3 font-medium">{enr.batchId?.name || '—'}</td>
                    <td className="px-4 py-3">{enr.batchId?.courseId?.name || '—'}</td>
                    <td className="px-4 py-3 tabular-nums">{formatPkr(enr.feeAmount)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={enr.status} />
                    </td>
                    <td className="px-4 py-3">{formatDate(enr.joinedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Fees Summary Card */}
      {(() => {
        const activeMonthly = enrollments
          .filter((e) => e.status === 'active')
          .reduce((sum, e) => sum + (e.feeAmount || 0), 0);
        const discType = student.discount?.type || 'none';
        const discVal = student.discount?.value || 0;
        const disc =
          discType === 'flat'
            ? Math.min(activeMonthly, discVal)
            : discType === 'percent'
              ? Math.round((activeMonthly * Math.min(100, discVal)) / 100)
              : 0;
        const monthlyPayable = Math.max(0, activeMonthly - disc);
        const totalBalance = vouchers.reduce(
          (sum, v) => sum + (v.status === 'cancelled' ? 0 : Math.max(0, (v.total || 0) - (v.paidAmount || 0))),
          0
        );
        const now = new Date();
        const hasOverdue = vouchers.some(
          (v) =>
            v.dueDate &&
            new Date(v.dueDate) < now &&
            (v.status === 'unpaid' || v.status === 'partial' || v.status === 'overdue')
        );

        return (
          <div className="rounded-2xl bg-surface-container-lowest p-space-lg shadow-sm">
            <h3 className="font-headline-md text-headline-md text-on-surface">Fees</h3>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <div className="text-label-md text-on-surface-variant">Monthly Payable</div>
                <div className="text-title-md font-semibold tabular-nums">
                  {formatPkr(monthlyPayable)}
                </div>
              </div>
              <div>
                <div className="text-label-md text-on-surface-variant">Total Balance</div>
                <div className="text-title-md font-semibold tabular-nums">
                  {formatPkr(totalBalance)}
                </div>
              </div>
              <div>
                <div className="text-label-md text-on-surface-variant">Overdue</div>
                <div className={`text-title-md font-semibold ${hasOverdue ? 'text-error' : 'text-on-surface'}`}>
                  {hasOverdue ? 'Yes' : 'No'}
                </div>
              </div>
            </div>
            {vouchers.length > 0 && (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-body-md">
                  <thead className="border-b border-outline-variant/60 text-label-md text-on-surface-variant">
                    <tr>
                      <th className="py-2 pr-4">Voucher</th>
                      <th className="py-2 pr-4">Month</th>
                      <th className="py-2 pr-4">Total</th>
                      <th className="py-2 pr-4">Paid</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/40">
                    {vouchers.map((v) => (
                      <tr key={v._id}>
                        <td className="py-2 pr-4 font-medium">{v.voucherNo}</td>
                        <td className="py-2 pr-4">{v.month}</td>
                        <td className="py-2 pr-4 tabular-nums">{formatPkr(v.total)}</td>
                        <td className="py-2 pr-4 tabular-nums">{formatPkr(v.paidAmount)}</td>
                        <td className="py-2">
                          <StatusBadge status={v.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      <QrCardPrintModal
        isOpen={qrOpen}
        onClose={() => setQrOpen(false)}
        cards={[
          {
            code: student.rollNo,
            fullName: student.fullName,
            roleLabel: 'Student ID',
            subtitle: student.parentName,
          },
        ]}
        title={`QR Card — ${student.rollNo}`}
      />
    </div>
  );
}
