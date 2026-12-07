import { useState } from 'react';
import { apiFetch } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { Modal } from './Modal.jsx';

export function AppLoginCard({
  entityType,
  entityId,
  loginLabel,
  loginCode,
  appLogin = { exists: false },
  onUpdated,
}) {
  const { showToast } = useToast();
  const [tempCreds, setTempCreds] = useState(null);
  const [busy, setBusy] = useState(false);

  const basePath = entityType === 'teacher' ? `/teachers/${entityId}` : `/students/${entityId}`;
  const roleWord = entityType === 'teacher' ? 'teacher' : 'student';

  async function handleCreateOrReset(action) {
    setBusy(true);
    try {
      const endpoint = action === 'create' ? `${basePath}/app-login` : `${basePath}/app-login/reset`;
      const res = await apiFetch(endpoint, { method: 'POST' });
      setTempCreds({
        loginId: res.loginId,
        temporaryPassword: res.temporaryPassword,
      });
      onUpdated?.();
    } catch (err) {
      showToast(err.message || 'Unable to update app login.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable() {
    if (!window.confirm(`Disable mobile app login for this ${roleWord}?`)) return;
    setBusy(true);
    try {
      await apiFetch(`${basePath}/app-login/disable`, { method: 'POST' });
      showToast('App login disabled.');
      onUpdated?.();
    } catch (err) {
      showToast(err.message || 'Unable to disable app login.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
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
          {loginLabel}: {loginCode}
        </p>

        <div className="mt-4 flex flex-col gap-2">
          {!appLogin.exists || appLogin.status !== 'active' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleCreateOrReset('create')}
              className="w-full rounded-lg bg-primary-container px-4 py-2 text-label-lg font-medium text-white hover:opacity-90 disabled:opacity-60"
            >
              Create app login
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleCreateOrReset('reset')}
                className="w-full rounded-lg border border-outline-variant bg-white px-4 py-2 text-label-lg text-on-surface hover:bg-surface-container-high disabled:opacity-60"
              >
                Reset app password
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDisable}
                className="w-full rounded-lg border border-error/40 px-4 py-2 text-label-lg text-error hover:bg-error-container/40 disabled:opacity-60"
              >
                Disable app login
              </button>
            </>
          )}
        </div>
      </div>

      <Modal
        isOpen={Boolean(tempCreds)}
        onClose={() => setTempCreds(null)}
        title="App Login Credentials"
        subtitle={`Shown once. Copy and share this temporary password with the ${roleWord}.`}
      >
        {tempCreds && (
          <div className="space-y-4">
            <div className="rounded-xl bg-surface-container-low p-4 font-mono text-body-md text-on-surface">
              <p>
                {loginLabel}: {tempCreds.loginId}
              </p>
              <p className="mt-1 text-[16px] font-bold text-primary">
                Temporary Password: {tempCreds.temporaryPassword}
              </p>
            </div>
            <p className="text-body-sm text-on-surface-variant">
              The {roleWord} will be required to set a new password on their first login.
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
    </>
  );
}
