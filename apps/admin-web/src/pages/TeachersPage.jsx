import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiFetch } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate, formatPkr } from '../lib/formatters.js';
import { DataTable } from '../components/DataTable.jsx';
import { Modal } from '../components/Modal.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { QrCardPrintModal } from '../components/QrCardPrintModal.jsx';
import { AppLoginCard } from '../components/AppLoginCard.jsx';

const PERMISSION_OPTIONS = [
  { key: 'attendance', label: 'Attendance' },
  { key: 'batches', label: 'Batches' },
  { key: 'students', label: 'Students' },
  { key: 'announcements', label: 'Announcements' },
];

const teacherSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required'),
  email: z.string().trim().email('Valid email is required'),
  phone: z.string().trim().min(7, 'Phone is required'),
  cnic: z.string().trim().optional(),
  joiningDate: z.string().optional(),
  monthlySalary: z.coerce.number().int().min(0, 'Salary must be a whole PKR integer'),
  status: z.enum(['active', 'inactive']),
});

const inputCls =
  'w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/15';

export function TeachersPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState(null);
  const [selectedPerms, setSelectedPerms] = useState(['attendance', 'batches']);
  const [qrCards, setQrCards] = useState([]);
  const [qrOpen, setQrOpen] = useState(false);

  const teachersQuery = useQuery({
    queryKey: ['teachers', page, search, statusFilter],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('q', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      return apiFetch(`/teachers?${params.toString()}`);
    },
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });

  const teacherDetailQuery = useQuery({
    queryKey: ['teacher', editingTeacher?._id],
    queryFn: () => apiFetch(`/teachers/${editingTeacher._id}`),
    enabled: Boolean(modalOpen && editingTeacher?._id),
  });

  const form = useForm({
    resolver: zodResolver(teacherSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      cnic: '',
      joiningDate: new Date().toISOString().slice(0, 10),
      monthlySalary: 0,
      status: 'active',
    },
  });

  function openCreate() {
    setEditingTeacher(null);
    setSelectedPerms(['attendance', 'batches']);
    form.reset({
      fullName: '',
      email: '',
      phone: '',
      cnic: '',
      joiningDate: new Date().toISOString().slice(0, 10),
      monthlySalary: 0,
      status: 'active',
    });
    setModalOpen(true);
  }

  function openEdit(teacher) {
    setEditingTeacher(teacher);
    form.reset({
      fullName: teacher.fullName || '',
      email: teacher.userId?.email || '',
      phone: teacher.phone || '',
      cnic: '',
      joiningDate: teacher.joiningDate ? String(teacher.joiningDate).slice(0, 10) : '',
      monthlySalary: teacher.monthlySalary || 0,
      status: teacher.status || 'active',
    });
    setModalOpen(true);
  }

  function togglePerm(key) {
    setSelectedPerms((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    );
  }

  async function onSubmit(values) {
    try {
      if (editingTeacher) {
        const body = {
          fullName: values.fullName,
          phone: values.phone,
          monthlySalary: Number(values.monthlySalary),
          status: values.status,
          ...(values.joiningDate ? { joiningDate: values.joiningDate } : {}),
          ...(values.cnic ? { cnic: values.cnic } : {}),
        };
        await apiFetch(`/teachers/${editingTeacher._id}`, { method: 'PATCH', body });
        showToast('Teacher updated.');
      } else {
        const body = {
          fullName: values.fullName,
          email: values.email,
          phone: values.phone,
          monthlySalary: Number(values.monthlySalary),
          status: values.status,
          permissions: selectedPerms,
          ...(values.joiningDate ? { joiningDate: values.joiningDate } : {}),
          ...(values.cnic ? { cnic: values.cnic } : {}),
        };
        await apiFetch('/teachers', { method: 'POST', body });
        showToast('Teacher added.');
      }
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['teachers'] });
    } catch (err) {
      showToast(err.message || 'Unable to save teacher.');
    }
  }

  const columns = [
    {
      key: 'employeeId',
      header: 'Employee ID',
      render: (t) => (
        <span className="font-mono text-[13px] font-semibold text-primary-container">
          {t.employeeId}
        </span>
      ),
    },
    { key: 'fullName', header: 'Name', render: (t) => <span className="font-medium">{t.fullName}</span> },
    { key: 'phone', header: 'Phone' },
    {
      key: 'cnicLast4',
      header: 'CNIC',
      render: (t) => (t.cnicLast4 ? `*****-*******-${t.cnicLast4}` : '—'),
    },
    {
      key: 'monthlySalary',
      header: 'Salary',
      render: (t) => <span className="tabular-nums font-medium">{formatPkr(t.monthlySalary)}</span>,
    },
    {
      key: 'joiningDate',
      header: 'Joined',
      render: (t) => formatDate(t.joiningDate),
    },
    {
      key: 'status',
      header: 'Status',
      render: (t) => <StatusBadge status={t.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (t) => (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => openEdit(t)}
            className="rounded-lg px-2.5 py-1 text-label-md text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => {
              setQrCards([
                {
                  code: t.employeeId,
                  fullName: t.fullName,
                  roleLabel: 'Teacher ID',
                  subtitle: t.phone,
                },
              ]);
              setQrOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-label-md text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-[16px]">qr_code_2</span>
            QR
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
            Faculty
          </p>
          <h2 className="font-headline-lg text-headline-lg text-on-surface">Teachers</h2>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2.5 text-label-lg font-medium text-white hover:opacity-90"
        >
          <span className="material-symbols-outlined text-[18px]">person_add</span>
          Add Teacher
        </button>
      </div>

      <DataTable
        columns={columns}
        rows={teachersQuery.data?.items || []}
        isLoading={teachersQuery.isLoading}
        isError={teachersQuery.isError}
        errorMessage={teachersQuery.error?.message}
        onRetry={() => teachersQuery.refetch()}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search employee ID, name, or phone..."
        filterSlot={
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-outline-variant bg-white px-3 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        }
        page={teachersQuery.data?.meta?.page || 1}
        totalPages={teachersQuery.data?.meta?.totalPages || 1}
        totalItems={teachersQuery.data?.meta?.total || 0}
        onPageChange={setPage}
        emptyIcon="person_book"
        emptyTitle="No teachers found"
        emptyAction={
          <button
            type="button"
            onClick={openCreate}
            className="rounded-lg bg-primary-container px-4 py-2 text-label-lg text-white hover:opacity-90"
          >
            Add Teacher
          </button>
        }
      />

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTeacher ? 'Edit Teacher' : 'Add Teacher'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Full Name</label>
            <input type="text" {...form.register('fullName')} className={inputCls} />
            {form.formState.errors.fullName && (
              <p className="mt-1 text-[13px] text-error">{form.formState.errors.fullName.message}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Phone</label>
            <input type="text" {...form.register('phone')} className={inputCls} />
            {form.formState.errors.phone && (
              <p className="mt-1 text-[13px] text-error">{form.formState.errors.phone.message}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">
              Email {editingTeacher ? '(account)' : '(creates login)'}
            </label>
            <input
              type="email"
              readOnly={Boolean(editingTeacher)}
              {...form.register('email')}
              className={`${inputCls} ${editingTeacher ? 'bg-surface-container-low' : ''}`}
            />
            {form.formState.errors.email && (
              <p className="mt-1 text-[13px] text-error">{form.formState.errors.email.message}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">
              CNIC (13 digits{editingTeacher ? ', leave blank to keep' : ''})
            </label>
            <input
              type="text"
              placeholder="42101-1234567-9"
              {...form.register('cnic')}
              className={inputCls}
            />
          </div>

          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Joining Date</label>
            <input type="date" {...form.register('joiningDate')} className={inputCls} />
          </div>

          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">
              Monthly Salary (PKR)
            </label>
            <input type="number" min="0" {...form.register('monthlySalary')} className={inputCls} />
          </div>

          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Status</label>
            <select {...form.register('status')} className={inputCls}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          {!editingTeacher && (
            <div className="sm:col-span-2">
              <label className="mb-2 block text-label-md text-on-surface-variant">Can access</label>
              <div className="flex flex-wrap gap-3">
                {PERMISSION_OPTIONS.map((perm) => (
                  <label
                    key={perm.key}
                    className="inline-flex items-center gap-2 rounded-lg border border-outline-variant px-3 py-1.5 text-body-md"
                  >
                    <input
                      type="checkbox"
                      checked={selectedPerms.includes(perm.key)}
                      onChange={() => togglePerm(perm.key)}
                      className="rounded border-outline-variant text-primary-container focus:ring-primary-container"
                    />
                    <span>{perm.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-outline-variant bg-white px-4 py-2 text-label-lg text-on-surface hover:bg-surface-container-high"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={form.formState.isSubmitting}
              className="rounded-lg bg-primary-container px-4 py-2 text-label-lg font-medium text-white hover:opacity-90 disabled:opacity-60"
            >
              {form.formState.isSubmitting
                ? 'Saving...'
                : editingTeacher
                  ? 'Save Changes'
                  : 'Create Teacher'}
            </button>
          </div>
        </form>

        {editingTeacher && (
          <div className="mt-6 border-t border-outline-variant/50 pt-5">
            <AppLoginCard
              entityType="teacher"
              entityId={editingTeacher._id}
              loginLabel="Employee ID"
              loginCode={editingTeacher.employeeId}
              appLogin={teacherDetailQuery.data?.appLogin || { exists: false }}
              onUpdated={() => {
                queryClient.invalidateQueries({ queryKey: ['teacher', editingTeacher._id] });
                queryClient.invalidateQueries({ queryKey: ['teachers'] });
              }}
            />
          </div>
        )}
      </Modal>

      <QrCardPrintModal
        isOpen={qrOpen}
        onClose={() => setQrOpen(false)}
        cards={qrCards}
        title={`QR Card — ${qrCards[0]?.code || ''}`}
      />
    </div>
  );
}
