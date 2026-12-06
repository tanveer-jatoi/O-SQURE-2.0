import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate, formatPkr } from '../lib/formatters.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { Modal } from '../components/Modal.jsx';
import { QrCardPrintModal } from '../components/QrCardPrintModal.jsx';

export function StudentProfilePage() {
  const { id } = useParams();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [qrOpen, setQrOpen] = useState(false);
  const [tempCreds, setTempCreds] = useState(null);
  const [appBusy, setAppBusy] = useState(false);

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

  const { student, enrollments = [], appLogin = { exists: false } } = profileQuery.data;

  async function handleCreateOrResetAppLogin(action) {
    setAppBusy(true);
    try {
      const endpoint =
        action === 'create'
          ? `/students/${id}/app-login`
          : `/students/${id}/app-login/reset`;
      const res = await apiFetch(endpoint, { method: 'POST' });
      setTempCreds({
        loginId: res.loginId,
        temporaryPassword: res.temporaryPassword,
      });
      queryClient.invalidateQueries({ queryKey: ['student', id] });
    } catch (err) {
      showToast(err.message || 'Unable to update app login.');
    } finally {
      setAppBusy(false);
    }
  }

  async function handleDisableAppLogin() {
    if (!window.confirm('Disable mobile app login for this student?')) return;
    setAppBusy(true);
    try {
      await apiFetch(`/students/${id}/app-login/disable`, { method: 'POST' });
      showToast('App login disabled.');
      queryClient.invalidateQueries({ queryKey: ['student', id] });
    } catch (err) {
      showToast(err.message || 'Unable to disable app login.');
    } finally {
      setAppBusy(false);
    }
  }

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

          <div className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-headline-md text-headline-md text-on-surface">Mobile App Login</h3>
              <StatusBadge
                status={
                  !appLogin.exists
                    ? 'draft'
                    : appLogin.status === 'active'
                      ? 'active'
                      : 'disabled'
                }
                label={!appLogin.exists ? 'Not created' : appLogin.status}
              />
            </div>
            <p className="mt-2 font-mono text-body-sm text-on-surface-variant">
              Roll No ID: {student.rollNo}
            </p>

            <div className="mt-4 flex flex-col gap-2">
              {(!appLogin.exists || appLogin.status !== 'active') ? (
                <button
                  type="button"
                  disabled={appBusy}
                  onClick={() => handleCreateOrResetAppLogin('create')}
                  className="w-full rounded-lg bg-primary-container px-4 py-2 text-label-lg font-medium text-white hover:opacity-90 disabled:opacity-60"
                >
                  Create app login
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={appBusy}
                    onClick={() => handleCreateOrResetAppLogin('reset')}
                    className="w-full rounded-lg border border-outline-variant bg-white px-4 py-2 text-label-lg text-on-surface hover:bg-surface-container-high disabled:opacity-60"
                  >
                    Reset app password
                  </button>
                  <button
                    type="button"
                    disabled={appBusy}
                    onClick={handleDisableAppLogin}
                    className="w-full rounded-lg border border-error/40 px-4 py-2 text-label-lg text-error hover:bg-error-container/40 disabled:opacity-60"
                  >
                    Disable app login
                  </button>
                </>
              )}
            </div>
          </div>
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

      <Modal
        isOpen={Boolean(tempCreds)}
        onClose={() => setTempCreds(null)}
        title="App Login Credentials"
        subtitle="Shown once. Copy and share this temporary password with the student."
      >
        {tempCreds && (
          <div className="space-y-4">
            <div className="rounded-xl bg-surface-container-low p-4 font-mono text-body-md text-on-surface">
              <p>Roll Number: {tempCreds.loginId}</p>
              <p className="mt-1 text-[16px] font-bold text-primary">
                Temporary Password: {tempCreds.temporaryPassword}
              </p>
            </div>
            <p className="text-body-sm text-on-surface-variant">
              The student will be required to set a new password on their first login.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(tempCreds.temporaryPassword);
                  showToast('Password copied.');
                }}
                className="rounded-lg border border-outline-variant bg-white px-4 py-2 text-label-lg"
              >
                Copy Password
              </button>
              <button
                type="button"
                onClick={() => setTempCreds(null)}
                className="rounded-lg bg-primary-container px-4 py-2 text-label-lg font-medium text-white"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
