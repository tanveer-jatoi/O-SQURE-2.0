import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { DataTable } from '../components/DataTable.jsx';
import { Modal } from '../components/Modal.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { QrCardPrintModal } from '../components/QrCardPrintModal.jsx';
import { formatPkr } from '../lib/formatters.js';

const studentSchema = z.object({
  rollNo: z.string().trim().min(1, 'Roll number is required'),
  fullName: z.string().trim().min(2, 'Full name is required'),
  parentName: z.string().trim().min(2, 'Parent name is required'),
  parentPhone: z.string().trim().optional(),
  phone: z.string().trim().min(7, 'Phone is required'),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
  dob: z.string().optional(),
  gender: z.enum(['male', 'female', 'other']),
  address: z.string().trim().optional(),
  status: z.enum(['active', 'frozen', 'dropped', 'completed']),
  batchId: z.string().optional(),
  monthlyFee: z.coerce.number().int().min(0).default(0),
  registrationFee: z.coerce.number().int().min(0).default(0),
  openingBalance: z.coerce.number().int().min(0).default(0),
  feeStartMonth: z.string().trim().optional(),
  discountType: z.enum(['none', 'flat', 'percent']),
  discountValue: z.coerce.number().int().min(0),
  discountReason: z.string().trim().optional(),
});

const inputCls =
  'w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/15';

export function StudentsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isOwner = user?.permissions?.includes('*');

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [qrCards, setQrCards] = useState([]);
  const [qrModalOpen, setQrModalOpen] = useState(false);

  const studentsQuery = useQuery({
    queryKey: ['students', page, search, statusFilter, batchFilter],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('q', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (batchFilter) params.set('batchId', batchFilter);
      return apiFetch(`/students?${params.toString()}`);
    },
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });

  const coursesQuery = useQuery({
    queryKey: ['courses'],
    queryFn: () => apiFetch('/courses'),
  });

  const batchesQuery = useQuery({
    queryKey: ['batches'],
    queryFn: () => apiFetch('/batches'),
  });

  const form = useForm({
    resolver: zodResolver(studentSchema),
    defaultValues: {
      rollNo: '',
      fullName: '',
      parentName: '',
      phone: '',
      email: '',
      dob: '',
      gender: 'male',
      address: '',
      status: 'active',
      batchId: '',
      discountType: 'none',
      discountValue: 0,
      discountReason: '',
    },
  });

  useEffect(() => {
    if (!modalOpen || editingStudent) return;
    apiFetch('/students/next-roll-no')
      .then((res) => {
        if (res?.rollNo) form.setValue('rollNo', res.rollNo);
      })
      .catch(() => {});
  }, [modalOpen, editingStudent, form]);

  function openCreateModal() {
    setEditingStudent(null);
    setSelectedCourseId('');
    form.reset({
      rollNo: '',
      fullName: '',
      parentName: '',
      phone: '',
      email: '',
      dob: '',
      gender: 'male',
      address: '',
      status: 'active',
      batchId: '',
      discountType: 'none',
      discountValue: 0,
      discountReason: '',
    });
    setModalOpen(true);
  }

  function openEditModal(student) {
    setEditingStudent(student);
    form.reset({
      rollNo: student.rollNo || '',
      fullName: student.fullName || '',
      parentName: student.parentName || '',
      phone: student.phone || '',
      email: student.email || '',
      dob: student.dob ? String(student.dob).slice(0, 10) : '',
      gender: student.gender || 'male',
      address: student.address || '',
      status: student.status || 'active',
      batchId: '',
      discountType: student.discount?.type || 'none',
      discountValue: student.discount?.value || 0,
      discountReason: student.discount?.reason || '',
    });
    setModalOpen(true);
  }

  async function onSubmit(values) {
    const payload = {
      ...(isOwner || editingStudent ? { rollNo: values.rollNo } : {}),
      fullName: values.fullName,
      parentName: values.parentName,
      parentPhone: values.parentPhone || '',
      phone: values.phone,
      email: values.email || '',
      dob: values.dob || null,
      gender: values.gender,
      address: values.address || '',
      status: values.status,
      registrationFee: Number(values.registrationFee) || 0,
      openingBalance: Number(values.openingBalance) || 0,
      feeStartMonth: values.feeStartMonth || '',
      discount: {
        type: values.discountType,
        value: Number(values.discountValue) || 0,
        reason: values.discountReason || '',
      },
      ...(!editingStudent
        ? {
            courseId: selectedCourseId,
            batchId: values.batchId,
            monthlyFee: Number(values.monthlyFee) || 0,
          }
        : {}),
    };

    if (!editingStudent && (!selectedCourseId || !values.batchId)) {
      showToast('Course and Batch are required when creating a student.');
      return;
    }

    try {
      if (editingStudent) {
        await apiFetch(`/students/${editingStudent._id}`, {
          method: 'PATCH',
          body: payload,
        });
        showToast('Student updated.');
      } else {
        await apiFetch('/students', {
          method: 'POST',
          body: payload,
        });
        showToast('Student added.');
      }
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['students'] });
    } catch (err) {
      showToast(err.message || 'Unable to save student.');
    }
  }

  function openSingleQr(student) {
    setQrCards([
      {
        code: student.rollNo,
        fullName: student.fullName,
        roleLabel: 'Student ID',
        subtitle: student.batches?.map((b) => b.name).join(', ') || student.parentName,
      },
    ]);
    setQrModalOpen(true);
  }

  function openBatchQr() {
    const rows = studentsQuery.data?.items || [];
    if (rows.length === 0) {
      showToast('No students in current view to print.');
      return;
    }
    setQrCards(
      rows.map((s) => ({
        code: s.rollNo,
        fullName: s.fullName,
        roleLabel: 'Student ID',
        subtitle: s.batches?.map((b) => b.name).join(', ') || s.parentName,
      }))
    );
    setQrModalOpen(true);
  }

  const courses = coursesQuery.data?.items || [];
  const batches = batchesQuery.data?.items || [];
  const filteredBatches = selectedCourseId
    ? batches.filter((b) => (b.courseId?._id || b.courseId) === selectedCourseId)
    : batches;

  const columns = [
    {
      key: 'rollNo',
      header: 'Roll No',
      render: (s) => (
        <Link
          to={`/students/${s._id}`}
          className="font-mono text-[13px] font-semibold text-primary-container hover:underline"
        >
          {s.rollNo}
        </Link>
      ),
    },
    {
      key: 'fullName',
      header: 'Name',
      render: (s) => (
        <Link to={`/students/${s._id}`} className="font-medium text-on-surface hover:underline">
          {s.fullName}
        </Link>
      ),
    },
    { key: 'parentName', header: 'Parent Name' },
    { key: 'phone', header: 'Phone' },
    {
      key: 'batches',
      header: 'Batch(es)',
      render: (s) =>
        s.batches?.length ? (
          <div className="flex flex-wrap gap-1">
            {s.batches.map((b) => (
              <span
                key={b._id}
                className="rounded-full bg-primary-fixed px-2.5 py-0.5 text-label-sm text-on-primary-fixed-variant"
              >
                {b.name}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-on-surface-variant">—</span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (s) => <StatusBadge status={s.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (s) => (
        <div className="flex items-center gap-1">
          <Link
            to={`/students/${s._id}`}
            className="rounded-lg px-2.5 py-1 text-label-md text-primary-container hover:bg-surface-container-high"
          >
            Profile
          </Link>
          <button
            type="button"
            onClick={() => openEditModal(s)}
            className="rounded-lg px-2.5 py-1 text-label-md text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => openSingleQr(s)}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-label-md text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
            title="Print QR Card"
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
            Directory
          </p>
          <h2 className="font-headline-lg text-headline-lg text-on-surface">Students</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openBatchQr}
            className="inline-flex items-center gap-2 rounded-lg border border-outline-variant bg-white px-4 py-2.5 text-label-lg text-on-surface hover:bg-surface-container-high"
          >
            <span className="material-symbols-outlined text-[18px]">print</span>
            Print Batch QR Cards
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2.5 text-label-lg font-medium text-white hover:opacity-90"
          >
            <span className="material-symbols-outlined text-[18px]">person_add</span>
            Add Student
          </button>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={studentsQuery.data?.items || []}
        isLoading={studentsQuery.isLoading}
        isError={studentsQuery.isError}
        errorMessage={studentsQuery.error?.message}
        onRetry={() => studentsQuery.refetch()}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search roll no, name, or phone..."
        filterSlot={
          <>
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
              <option value="frozen">Frozen</option>
              <option value="dropped">Dropped</option>
              <option value="completed">Completed</option>
            </select>
            <select
              value={batchFilter}
              onChange={(e) => {
                setBatchFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-outline-variant bg-white px-3 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none"
            >
              <option value="">All Batches</option>
              {batches.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          </>
        }
        page={studentsQuery.data?.meta?.page || 1}
        totalPages={studentsQuery.data?.meta?.totalPages || 1}
        totalItems={studentsQuery.data?.meta?.total || 0}
        onPageChange={setPage}
        emptyIcon="school"
        emptyTitle="No students found"
        emptyAction={
          <button
            type="button"
            onClick={openCreateModal}
            className="rounded-lg bg-primary-container px-4 py-2 text-label-lg text-white hover:opacity-90"
          >
            Add Student
          </button>
        }
      />

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingStudent ? 'Edit Student' : 'Add Student'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Roll Number</label>
            <input
              type="text"
              readOnly={!isOwner}
              {...form.register('rollNo')}
              className={`${inputCls} font-mono ${!isOwner ? 'bg-surface-container-low' : ''}`}
            />
            {form.formState.errors.rollNo && (
              <p className="mt-1 text-[13px] text-error">{form.formState.errors.rollNo.message}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Status</label>
            <select {...form.register('status')} className={inputCls}>
              <option value="active">Active</option>
              <option value="frozen">Frozen</option>
              <option value="dropped">Dropped</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Full Name</label>
            <input type="text" {...form.register('fullName')} className={inputCls} />
            {form.formState.errors.fullName && (
              <p className="mt-1 text-[13px] text-error">{form.formState.errors.fullName.message}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Parent Name</label>
            <input type="text" {...form.register('parentName')} className={inputCls} />
            {form.formState.errors.parentName && (
              <p className="mt-1 text-[13px] text-error">
                {form.formState.errors.parentName.message}
              </p>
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
              Email (optional)
            </label>
            <input type="email" {...form.register('email')} className={inputCls} />
          </div>

          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Date of Birth</label>
            <input type="date" {...form.register('dob')} className={inputCls} />
          </div>

          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Gender</label>
            <select {...form.register('gender')} className={inputCls}>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-label-md text-on-surface-variant">Address</label>
            <input type="text" {...form.register('address')} className={inputCls} />
          </div>

          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Parent Phone (optional)</label>
            <input type="text" {...form.register('parentPhone')} className={inputCls} />
          </div>

          {!editingStudent && (
            <>
              <div>
                <label className="mb-1 block text-label-md text-on-surface-variant">
                  Course *
                </label>
                <select
                  value={selectedCourseId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    setSelectedCourseId(cid);
                    form.setValue('batchId', '');
                    const picked = courses.find((c) => c._id === cid);
                    if (picked) {
                      form.setValue('monthlyFee', picked.monthlyFee ?? 0);
                      form.setValue('registrationFee', picked.registrationFee ?? 0);
                    }
                  }}
                  className={inputCls}
                >
                  <option value="">Select course...</option>
                  {Object.entries(
                    courses
                      .filter((c) => c.isActive !== false)
                      .reduce((acc, c) => {
                        const cat = c.category || 'General';
                        if (!acc[cat]) acc[cat] = [];
                        acc[cat].push(c);
                        return acc;
                      }, {})
                  ).map(([cat, list]) => (
                    <optgroup key={cat} label={cat}>
                      {list.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name} ({formatPkr(c.monthlyFee)})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-label-md text-on-surface-variant">
                  Batch *
                </label>
                <select {...form.register('batchId')} className={inputCls}>
                  <option value="">Select batch...</option>
                  {filteredBatches.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="sm:col-span-2 mt-2 border-t border-outline-variant/60 pt-3">
            <h4 className="mb-2 text-title-sm font-semibold text-on-surface">Fees</h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {!editingStudent && (
                <div>
                  <label className="mb-1 block text-label-md text-on-surface-variant">
                    Monthly Fee (PKR)
                  </label>
                  <input type="number" min="0" {...form.register('monthlyFee')} className={inputCls} />
                </div>
              )}
              <div>
                <label className="mb-1 block text-label-md text-on-surface-variant">
                  Registration Fee (one-time)
                </label>
                <input type="number" min="0" {...form.register('registrationFee')} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-label-md text-on-surface-variant">
                  Previous Dues / Opening Balance
                </label>
                <input type="number" min="0" {...form.register('openingBalance')} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-label-md text-on-surface-variant">
                  Fee Start Month (YYYY-MM)
                </label>
                <input
                  type="text"
                  placeholder={new Date().toISOString().slice(0, 7)}
                  {...form.register('feeStartMonth')}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-label-md text-on-surface-variant">Discount Type</label>
                <select {...form.register('discountType')} className={inputCls}>
                  <option value="none">None</option>
                  <option value="flat">Flat (PKR)</option>
                  <option value="percent">Percent (%)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-label-md text-on-surface-variant">
                  Discount Value
                </label>
                <input type="number" min="0" {...form.register('discountValue')} className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-label-md text-on-surface-variant">
                  Discount Reason
                </label>
                <input type="text" {...form.register('discountReason')} className={inputCls} />
              </div>
            </div>
            {(() => {
              const mFee = Number(form.watch('monthlyFee')) || 0;
              const dType = form.watch('discountType');
              const dVal = Number(form.watch('discountValue')) || 0;
              const disc =
                dType === 'flat'
                  ? Math.min(mFee, dVal)
                  : dType === 'percent'
                    ? Math.round((mFee * Math.min(100, dVal)) / 100)
                    : 0;
              const payable = Math.max(0, mFee - disc);
              return (
                <p className="mt-2 text-label-md font-semibold text-primary-container">
                  Monthly payable: {formatPkr(payable)} after discount
                </p>
              );
            })()}
          </div>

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
                : editingStudent
                  ? 'Save Changes'
                  : 'Create Student'}
            </button>
          </div>
        </form>
      </Modal>

      <QrCardPrintModal
        isOpen={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        cards={qrCards}
        title={qrCards.length === 1 ? `QR Card — ${qrCards[0]?.code}` : 'Batch QR Cards'}
      />
    </div>
  );
}
