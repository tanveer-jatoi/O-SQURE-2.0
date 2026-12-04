import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiFetch } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { DataTable } from '../components/DataTable.jsx';
import { Modal } from '../components/Modal.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

const ACCESS_SECTIONS = [
  { key: 'students', label: 'Students' },
  { key: 'teachers', label: 'Teachers' },
  { key: 'batches', label: 'Batches' },
  { key: 'attendance', label: 'Attendance' },
  { key: 'fees', label: 'Fees' },
  { key: 'salary', label: 'Salary' },
  { key: 'announcements', label: 'Announcements' },
  { key: 'audit', label: 'Audit Logs' },
  { key: 'settings', label: 'Settings' },
];

const TEACHER_DEFAULTS = ['attendance', 'batches'];

const userSchema = z.object({
  fullName: z.string().trim().min(2, 'Name is required'),
  email: z.string().trim().email('Valid email is required'),
  phone: z.string().trim().optional(),
  role: z.enum(['admin', 'teacher']),
  password: z.string().optional(),
  status: z.enum(['active', 'disabled', 'locked']),
});

const inputCls =
  'w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/15';

export function UsersPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [permissions, setPermissions] = useState([]);
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  const usersQuery = useQuery({
    queryKey: ['users', page, search],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('q', search.trim());
      return apiFetch(`/users?${params.toString()}`);
    },
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });

  const form = useForm({
    resolver: zodResolver(userSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      role: 'teacher',
      password: '',
      status: 'active',
    },
  });

  function openCreate() {
    setEditingUser(null);
    setPermissions(TEACHER_DEFAULTS);
    form.reset({
      fullName: '',
      email: '',
      phone: '',
      role: 'teacher',
      password: '',
      status: 'active',
    });
    setModalOpen(true);
  }

  function openEdit(u) {
    setEditingUser(u);
    setPermissions(u.permissions || []);
    form.reset({
      fullName: u.fullName || '',
      email: u.email || '',
      phone: u.phone || '',
      role: u.role === 'admin' ? 'admin' : 'teacher',
      password: '',
      status: u.status || 'active',
    });
    setModalOpen(true);
  }

  function handleRoleChange(nextRole) {
    form.setValue('role', nextRole);
    if (!editingUser) {
      setPermissions(nextRole === 'teacher' ? TEACHER_DEFAULTS : []);
    }
  }

  function togglePerm(key) {
    setPermissions((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    );
  }

  async function onSubmit(values) {
    try {
      if (editingUser) {
        await apiFetch(`/users/${editingUser._id}`, {
          method: 'PATCH',
          body: {
            fullName: values.fullName,
            ...(values.phone ? { phone: values.phone } : {}),
            role: values.role,
            status: values.status,
            permissions,
          },
        });
        showToast('User updated.');
      } else {
        if (!values.password || values.password.length < 8) {
          showToast('Password must be at least 8 characters.');
          return;
        }
        await apiFetch('/users', {
          method: 'POST',
          body: {
            fullName: values.fullName,
            email: values.email,
            ...(values.phone ? { phone: values.phone } : {}),
            password: values.password,
            role: values.role,
            permissions,
          },
        });
        showToast('User created.');
      }
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['users'] });
    } catch (err) {
      showToast(err.message || 'Unable to save user.');
    }
  }

  async function handleAdminPasswordReset(e) {
    e.preventDefault();
    if (!resetTarget || resetPasswordVal.length < 8) {
      showToast('Password must be at least 8 characters.');
      return;
    }
    try {
      await apiFetch(`/users/${resetTarget._id}/reset-password`, {
        method: 'POST',
        body: { newPassword: resetPasswordVal },
      });
      showToast('Password reset successfully.');
      setResetTarget(null);
      setResetPasswordVal('');
    } catch (err) {
      showToast(err.message || 'Unable to reset password.');
    }
  }

  const columns = [
    { key: 'fullName', header: 'Name', render: (u) => <span className="font-medium">{u.fullName}</span> },
    { key: 'email', header: 'Email' },
    {
      key: 'role',
      header: 'Role',
      render: (u) => <span className="capitalize">{u.role}</span>,
    },
    {
      key: 'permissions',
      header: 'Can Access',
      render: (u) =>
        u.permissions?.includes('*') ? (
          <span className="rounded-full bg-primary-fixed px-2.5 py-0.5 text-label-sm text-on-primary-fixed-variant">
            All sections (*)
          </span>
        ) : u.permissions?.length ? (
          <div className="flex flex-wrap gap-1">
            {u.permissions.map((p) => (
              <span
                key={p}
                className="rounded-full bg-surface-container px-2 py-0.5 text-label-sm capitalize text-on-surface-variant"
              >
                {p}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-on-surface-variant">None</span>
        ),
    },
    { key: 'status', header: 'Status', render: (u) => <StatusBadge status={u.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (u) => (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => openEdit(u)}
            className="rounded-lg px-2.5 py-1 text-label-md text-primary-container hover:bg-surface-container-high"
          >
            Edit Access
          </button>
          <button
            type="button"
            onClick={() => {
              setResetTarget(u);
              setResetPasswordVal('');
            }}
            className="rounded-lg px-2.5 py-1 text-label-md text-on-surface-variant hover:bg-surface-container-high"
          >
            Reset PW
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
            Access Control
          </p>
          <h2 className="font-headline-lg text-headline-lg text-on-surface">
            Users &amp; Permissions
          </h2>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2.5 text-label-lg font-medium text-white hover:opacity-90"
        >
          <span className="material-symbols-outlined text-[18px]">person_add</span>
          Add User
        </button>
      </div>

      <DataTable
        columns={columns}
        rows={usersQuery.data?.items || []}
        isLoading={usersQuery.isLoading}
        isError={usersQuery.isError}
        onRetry={() => usersQuery.refetch()}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search name, email, or phone..."
        page={usersQuery.data?.meta?.page || 1}
        totalPages={usersQuery.data?.meta?.totalPages || 1}
        totalItems={usersQuery.data?.meta?.total || 0}
        onPageChange={setPage}
        emptyIcon="manage_accounts"
        emptyTitle="No users found"
      />

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingUser ? `Edit User — ${editingUser.fullName}` : 'Add User'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-label-md text-on-surface-variant">Name</label>
              <input type="text" {...form.register('fullName')} className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-label-md text-on-surface-variant">Email</label>
              <input
                type="email"
                readOnly={Boolean(editingUser)}
                {...form.register('email')}
                className={`${inputCls} ${editingUser ? 'bg-surface-container-low' : ''}`}
              />
            </div>
            <div>
              <label className="mb-1 block text-label-md text-on-surface-variant">Phone</label>
              <input type="text" {...form.register('phone')} className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-label-md text-on-surface-variant">Role</label>
              <select
                value={form.watch('role')}
                onChange={(e) => handleRoleChange(e.target.value)}
                className={inputCls}
              >
                <option value="admin">Admin</option>
                <option value="teacher">Teacher</option>
              </select>
            </div>
            {!editingUser ? (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-label-md text-on-surface-variant">
                  Temporary Password (min 8 chars)
                </label>
                <input type="password" {...form.register('password')} className={inputCls} />
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-label-md text-on-surface-variant">Status</label>
                <select {...form.register('status')} className={inputCls}>
                  <option value="active">Active</option>
                  <option value="disabled">Disabled</option>
                  <option value="locked">Locked</option>
                </select>
              </div>
            )}
          </div>

          {!permissions.includes('*') && (
            <div>
              <label className="mb-2 block text-label-md text-on-surface-variant">
                Can access
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {ACCESS_SECTIONS.map((sec) => (
                  <label
                    key={sec.key}
                    className="inline-flex items-center gap-2 rounded-lg border border-outline-variant px-3 py-2 text-body-md"
                  >
                    <input
                      type="checkbox"
                      checked={permissions.includes(sec.key)}
                      onChange={() => togglePerm(sec.key)}
                      className="rounded border-outline-variant text-primary-container focus:ring-primary-container"
                    />
                    <span>{sec.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-outline-variant bg-white px-4 py-2 text-label-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={form.formState.isSubmitting}
              className="rounded-lg bg-primary-container px-4 py-2 text-label-lg font-medium text-white"
            >
              {editingUser ? 'Save Changes' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={`Reset Password — ${resetTarget?.fullName || ''}`}
      >
        <form onSubmit={handleAdminPasswordReset} className="space-y-4">
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">
              New Password (min 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={resetPasswordVal}
              onChange={(e) => setResetPasswordVal(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              className="rounded-lg border border-outline-variant bg-white px-4 py-2 text-label-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-tertiary-container px-4 py-2 text-label-lg font-medium text-white"
            >
              Reset Password
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
