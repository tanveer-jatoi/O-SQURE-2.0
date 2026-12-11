import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiFetch } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatPkr } from '../lib/formatters.js';
import { DataTable } from '../components/DataTable.jsx';
import { Modal } from '../components/Modal.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const courseSchema = z.object({
  name: z.string().trim().min(2, 'Course name is required'),
  category: z.string().trim().optional().default(''),
  durationMonths: z.union([z.coerce.number().int().min(1), z.literal('')]).optional(),
  monthlyFee: z.coerce.number().int().min(0, 'Monthly fee must be whole PKR'),
  registrationFee: z.coerce.number().int().min(0, 'Registration fee must be whole PKR').default(0),
  schedule: z.string().trim().optional().default(''),
  isActive: z.boolean(),
});

const batchSchema = z.object({
  name: z.string().trim().min(2, 'Batch name is required'),
  courseId: z.string().min(1, 'Course is required'),
  teacherId: z.string().optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  room: z.string().optional(),
  capacity: z.coerce.number().int().min(1),
  status: z.enum(['active', 'completed', 'cancelled']),
});

const inputCls =
  'w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/15';

export function BatchesPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState('batches');
  const [courseSearch, setCourseSearch] = useState('');
  const [courseCategoryFilter, setCourseCategoryFilter] = useState('');
  const [courseModal, setCourseModal] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [batchModal, setBatchModal] = useState(false);
  const [editingBatch, setEditingBatch] = useState(null);
  const [selectedDays, setSelectedDays] = useState(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const [rosterBatchId, setRosterBatchId] = useState(null);
  const [enrollStudentId, setEnrollStudentId] = useState('');

  const coursesQuery = useQuery({
    queryKey: ['courses'],
    queryFn: () => apiFetch('/courses'),
  });

  const batchesQuery = useQuery({
    queryKey: ['batches'],
    queryFn: () => apiFetch('/batches'),
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });

  const teachersQuery = useQuery({
    queryKey: ['teachers-dropdown'],
    queryFn: () => apiFetch('/teachers?limit=100'),
  });

  const studentsQuery = useQuery({
    queryKey: ['students-dropdown'],
    queryFn: () => apiFetch('/students?limit=100&status=active'),
    enabled: Boolean(rosterBatchId),
  });

  const rosterQuery = useQuery({
    queryKey: ['batch-detail', rosterBatchId],
    queryFn: () => apiFetch(`/batches/${rosterBatchId}`),
    enabled: Boolean(rosterBatchId),
  });

  const courseForm = useForm({
    resolver: zodResolver(courseSchema),
    defaultValues: { name: '', monthlyFee: 0, isActive: true },
  });

  const batchForm = useForm({
    resolver: zodResolver(batchSchema),
    defaultValues: {
      name: '',
      courseId: '',
      teacherId: '',
      startTime: '09:00',
      endTime: '11:00',
      room: '',
      capacity: 40,
      status: 'active',
    },
  });

  function openCourseModal(course = null) {
    setEditingCourse(course);
    courseForm.reset({
      name: course?.name || '',
      category: course?.category || '',
      durationMonths: course?.durationMonths ?? '',
      monthlyFee: course?.monthlyFee ?? 0,
      registrationFee: course?.registrationFee ?? 0,
      schedule: course?.schedule || '',
      isActive: course?.isActive ?? true,
    });
    setCourseModal(true);
  }

  function openBatchModal(batch = null) {
    setEditingBatch(batch);
    setSelectedDays(batch?.days?.length ? batch.days : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    batchForm.reset({
      name: batch?.name || '',
      courseId: batch?.courseId?._id || batch?.courseId || '',
      teacherId: batch?.teacherId?._id || batch?.teacherId || '',
      startTime: batch?.startTime || '09:00',
      endTime: batch?.endTime || '11:00',
      room: batch?.room || '',
      capacity: batch?.capacity || 40,
      status: batch?.status || 'active',
    });
    setBatchModal(true);
  }

  async function onCourseSubmit(values) {
    try {
      const payload = {
        ...values,
        durationMonths: values.durationMonths === '' || values.durationMonths === undefined ? null : Number(values.durationMonths),
      };
      if (editingCourse) {
        await apiFetch(`/courses/${editingCourse._id}`, { method: 'PATCH', body: payload });
        showToast('Course updated.');
      } else {
        await apiFetch('/courses', { method: 'POST', body: payload });
        showToast('Course created.');
      }
      setCourseModal(false);
      queryClient.invalidateQueries({ queryKey: ['courses'] });
    } catch (err) {
      showToast(err.message || 'Unable to save course.');
    }
  }

  async function onBatchSubmit(values) {
    const payload = {
      ...values,
      teacherId: values.teacherId || null,
      days: selectedDays,
      capacity: Number(values.capacity),
    };

    try {
      if (editingBatch) {
        await apiFetch(`/batches/${editingBatch._id}`, { method: 'PATCH', body: payload });
        showToast('Batch updated.');
      } else {
        await apiFetch('/batches', { method: 'POST', body: payload });
        showToast('Batch created.');
      }
      setBatchModal(false);
      queryClient.invalidateQueries({ queryKey: ['batches'] });
    } catch (err) {
      showToast(err.message || 'Unable to save batch.');
    }
  }

  async function handleEnroll() {
    if (!rosterBatchId || !enrollStudentId) return;
    try {
      await apiFetch(`/batches/${rosterBatchId}/enroll`, {
        method: 'POST',
        body: { studentId: enrollStudentId },
      });
      setEnrollStudentId('');
      showToast('Student enrolled.');
      queryClient.invalidateQueries({ queryKey: ['batch-detail', rosterBatchId] });
      queryClient.invalidateQueries({ queryKey: ['batches'] });
    } catch (err) {
      showToast(err.message || 'Unable to enroll student.');
    }
  }

  async function handleLeave(enrollmentId) {
    if (!window.confirm('Remove this student from the batch?')) return;
    try {
      await apiFetch(`/enrollments/${enrollmentId}/leave`, { method: 'POST' });
      showToast('Enrollment ended.');
      queryClient.invalidateQueries({ queryKey: ['batch-detail', rosterBatchId] });
      queryClient.invalidateQueries({ queryKey: ['batches'] });
    } catch (err) {
      showToast(err.message || 'Unable to update enrollment.');
    }
  }

  const batchColumns = [
    { key: 'name', header: 'Batch', render: (b) => <span className="font-medium">{b.name}</span> },
    { key: 'course', header: 'Course', render: (b) => b.courseId?.name || '—' },
    { key: 'teacher', header: 'Teacher', render: (b) => b.teacherId?.fullName || 'Unassigned' },
    {
      key: 'schedule',
      header: 'Schedule',
      render: (b) =>
        b.days?.length
          ? `${b.days.join(', ')} ${b.startTime ? `(${b.startTime}–${b.endTime})` : ''}`
          : '—',
    },
    { key: 'room', header: 'Room', render: (b) => b.room || '—' },
    {
      key: 'capacity',
      header: 'Enrolled',
      render: (b) => (
        <span className="tabular-nums">
          {b.enrolledCount || 0} / {b.capacity}
        </span>
      ),
    },
    { key: 'status', header: 'Status', render: (b) => <StatusBadge status={b.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (b) => (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setRosterBatchId(b._id)}
            className="rounded-lg px-2.5 py-1 text-label-md text-primary-container hover:bg-surface-container-high"
          >
            Roster
          </button>
          <button
            type="button"
            onClick={() => openBatchModal(b)}
            className="rounded-lg px-2.5 py-1 text-label-md text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
          >
            Edit
          </button>
        </div>
      ),
    },
  ];

  const allCourses = coursesQuery.data?.items || [];
  const courseCategories = Array.from(new Set(allCourses.map((c) => c.category).filter(Boolean))).sort();
  const filteredCourses = allCourses.filter((c) => {
    const matchesSearch =
      !courseSearch.trim() || c.name.toLowerCase().includes(courseSearch.trim().toLowerCase());
    const matchesCat = !courseCategoryFilter || c.category === courseCategoryFilter;
    return matchesSearch && matchesCat;
  });

  const activeCoursesByCategory = allCourses
    .filter((c) => c.isActive)
    .reduce((acc, c) => {
      const cat = c.category || 'General';
      if (!acc[cat]) acc[cat] = [];
      acc[cat].push(c);
      return acc;
    }, {});

  const courseColumns = [
    {
      key: 'name',
      header: 'Course Name',
      render: (c) => (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{c.name}</span>
          {c.monthlyFee === 0 && (
            <span className="rounded-full bg-[#ffe6d6] px-2 py-0.5 text-[11px] font-medium text-[#9a3412]">
              Fee not set
            </span>
          )}
        </div>
      ),
    },
    { key: 'category', header: 'Category', render: (c) => c.category || '—' },
    {
      key: 'durationMonths',
      header: 'Duration',
      render: (c) => (c.durationMonths ? `${c.durationMonths} mo` : '—'),
    },
    {
      key: 'monthlyFee',
      header: 'Monthly Fee',
      render: (c) => <span className="tabular-nums">{formatPkr(c.monthlyFee)}</span>,
    },
    {
      key: 'registrationFee',
      header: 'Reg. Fee',
      render: (c) => <span className="tabular-nums">{formatPkr(c.registrationFee || 0)}</span>,
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (c) => <StatusBadge status={c.isActive ? 'active' : 'inactive'} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (c) => (
        <button
          type="button"
          onClick={() => openCourseModal(c)}
          className="rounded-lg px-2.5 py-1 text-label-md text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
        >
          Edit
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
            Academics
          </p>
          <h2 className="font-headline-lg text-headline-lg text-on-surface">
            Batches &amp; Courses
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openCourseModal()}
            className="inline-flex items-center gap-2 rounded-lg border border-outline-variant bg-white px-4 py-2.5 text-label-lg text-on-surface hover:bg-surface-container-high"
          >
            <span className="material-symbols-outlined text-[18px]">menu_book</span>
            Add Course
          </button>
          <button
            type="button"
            onClick={() => openBatchModal()}
            className="inline-flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2.5 text-label-lg font-medium text-white hover:opacity-90"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            Add Batch
          </button>
        </div>
      </div>

      <div className="inline-flex rounded-xl bg-surface-container-lowest p-1 shadow-sm">
        {['batches', 'courses'].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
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

      {tab === 'batches' ? (
        <DataTable
          columns={batchColumns}
          rows={batchesQuery.data?.items || []}
          isLoading={batchesQuery.isLoading}
          isError={batchesQuery.isError}
          onRetry={() => batchesQuery.refetch()}
          emptyIcon="groups"
          emptyTitle="No batches created yet"
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={courseSearch}
              onChange={(e) => setCourseSearch(e.target.value)}
              placeholder="Search courses..."
              className="w-full rounded-lg border border-outline-variant bg-white px-3 py-2 text-body-md sm:max-w-xs"
            />
            <select
              value={courseCategoryFilter}
              onChange={(e) => setCourseCategoryFilter(e.target.value)}
              className="w-full rounded-lg border border-outline-variant bg-white px-3 py-2 text-body-md sm:max-w-xs"
            >
              <option value="">All Categories</option>
              {courseCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <DataTable
            columns={courseColumns}
            rows={filteredCourses}
            isLoading={coursesQuery.isLoading}
            isError={coursesQuery.isError}
            onRetry={() => coursesQuery.refetch()}
            emptyIcon="menu_book"
            emptyTitle="No courses created yet"
          />
        </div>
      )}

      {/* Course Modal */}
      <Modal
        isOpen={courseModal}
        onClose={() => setCourseModal(false)}
        title={editingCourse ? 'Edit Course' : 'Add Course'}
      >
        <form onSubmit={courseForm.handleSubmit(onCourseSubmit)} className="space-y-4">
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Course Name</label>
            <input type="text" {...courseForm.register('name')} className={inputCls} />
            {courseForm.formState.errors.name && (
              <p className="mt-1 text-[13px] text-error">
                {courseForm.formState.errors.name.message}
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-label-md text-on-surface-variant">Category</label>
              <input type="text" {...courseForm.register('category')} placeholder="e.g. Web Development" className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-label-md text-on-surface-variant">Duration (months)</label>
              <input type="number" min="1" {...courseForm.register('durationMonths')} placeholder="e.g. 6" className={inputCls} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-label-md text-on-surface-variant">
                Monthly Fee (PKR)
              </label>
              <input type="number" min="0" {...courseForm.register('monthlyFee')} className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-label-md text-on-surface-variant">
                Registration Fee (PKR)
              </label>
              <input type="number" min="0" {...courseForm.register('registrationFee')} className={inputCls} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Schedule</label>
            <input type="text" {...courseForm.register('schedule')} placeholder="e.g. 2 hrs / 3 days a week" className={inputCls} />
          </div>
          <label className="inline-flex items-center gap-2 text-body-md">
            <input type="checkbox" {...courseForm.register('isActive')} className="rounded" />
            <span>Active course</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCourseModal(false)}
              className="rounded-lg border border-outline-variant bg-white px-4 py-2 text-label-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={courseForm.formState.isSubmitting}
              className="rounded-lg bg-primary-container px-4 py-2 text-label-lg font-medium text-white"
            >
              Save Course
            </button>
          </div>
        </form>
      </Modal>

      {/* Batch Modal */}
      <Modal
        isOpen={batchModal}
        onClose={() => setBatchModal(false)}
        title={editingBatch ? 'Edit Batch' : 'Add Batch'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={batchForm.handleSubmit(onBatchSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Batch Name</label>
            <input type="text" {...batchForm.register('name')} className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Course</label>
            <select {...batchForm.register('courseId')} className={inputCls}>
              <option value="">Select course...</option>
              {Object.entries(activeCoursesByCategory).map(([cat, list]) => (
                <optgroup key={cat} label={cat}>
                  {list.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Teacher</label>
            <select {...batchForm.register('teacherId')} className={inputCls}>
              <option value="">Unassigned</option>
              {(teachersQuery.data?.items || []).map((t) => (
                <option key={t._id} value={t._id}>
                  {t.fullName} ({t.employeeId})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Room</label>
            <input type="text" {...batchForm.register('room')} className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Start Time</label>
            <input type="time" {...batchForm.register('startTime')} className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">End Time</label>
            <input type="time" {...batchForm.register('endTime')} className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Capacity</label>
            <input type="number" min="1" {...batchForm.register('capacity')} className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Status</label>
            <select {...batchForm.register('status')} className={inputCls}>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-2 block text-label-md text-on-surface-variant">Days</label>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((day) => {
                const active = selectedDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() =>
                      setSelectedDays((prev) =>
                        active ? prev.filter((d) => d !== day) : [...prev, day]
                      )
                    }
                    className={`rounded-lg px-3 py-1.5 text-label-md transition-colors ${
                      active
                        ? 'bg-primary-container text-white'
                        : 'border border-outline-variant bg-white text-on-surface-variant'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
            <button
              type="button"
              onClick={() => setBatchModal(false)}
              className="rounded-lg border border-outline-variant bg-white px-4 py-2 text-label-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={batchForm.formState.isSubmitting}
              className="rounded-lg bg-primary-container px-4 py-2 text-label-lg font-medium text-white"
            >
              Save Batch
            </button>
          </div>
        </form>
      </Modal>

      {/* Batch Roster & Enroll Modal */}
      <Modal
        isOpen={Boolean(rosterBatchId)}
        onClose={() => setRosterBatchId(null)}
        title={`Batch Roster — ${rosterQuery.data?.batch?.name || ''}`}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              value={enrollStudentId}
              onChange={(e) => setEnrollStudentId(e.target.value)}
              className={`${inputCls} flex-1`}
            >
              <option value="">Select active student to enroll...</option>
              {(studentsQuery.data?.items || []).map((s) => (
                <option key={s._id} value={s._id}>
                  {s.rollNo} — {s.fullName}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleEnroll}
              disabled={!enrollStudentId}
              className="rounded-lg bg-primary-container px-4 py-2 text-label-lg font-medium text-white disabled:opacity-50"
            >
              Enroll Student
            </button>
          </div>

          <div className="divide-y divide-outline-variant/50 rounded-xl border border-outline-variant/60">
            {(rosterQuery.data?.enrollments || []).length === 0 ? (
              <p className="p-4 text-center text-body-md text-on-surface-variant">
                No active students enrolled in this batch.
              </p>
            ) : (
              rosterQuery.data.enrollments.map((enr) => (
                <div key={enr._id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <p className="font-medium text-on-surface">
                      {enr.studentId?.fullName}{' '}
                      <span className="font-mono text-label-md text-primary-container">
                        ({enr.studentId?.rollNo})
                      </span>
                    </p>
                    <p className="text-body-sm text-on-surface-variant">
                      Fee: {formatPkr(enr.feeAmount)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLeave(enr._id)}
                    className="rounded-lg px-2.5 py-1 text-label-md text-error hover:bg-error-container/50"
                  >
                    Remove
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
