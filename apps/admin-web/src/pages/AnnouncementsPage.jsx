import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate } from '../lib/formatters.js';
import { Modal } from '../components/Modal.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

const AUDIENCES = [
  { key: 'all', label: 'All Users' },
  { key: 'students', label: 'Students Only' },
  { key: 'teachers', label: 'Teachers' },
  { key: 'batches', label: 'Specific Batches' },
];

const CATEGORIES = ['general', 'fees', 'exams', 'holiday'];

const inputCls =
  'w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/15';

export function AnnouncementsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState('published');
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [audience, setAudience] = useState('all');
  const [batchIds, setBatchIds] = useState([]);
  const [category, setCategory] = useState('general');
  const [priority, setPriority] = useState('normal');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const announcementsQuery = useQuery({
    queryKey: ['announcements', statusFilter],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '50' });
      if (statusFilter) params.set('status', statusFilter);
      return apiFetch(`/announcements?${params.toString()}`);
    },
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });

  const batchesQuery = useQuery({
    queryKey: ['batches'],
    queryFn: () => apiFetch('/batches'),
    enabled: modalOpen && audience === 'batches',
  });

  function insertMarkdown(snippet) {
    setMessage((prev) => (prev ? `${prev} ${snippet}` : snippet));
  }

  async function handleCreate(targetStatus) {
    if (title.trim().length < 2 || message.trim().length < 2) {
      showToast('Title and message are required.');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/announcements', {
        method: 'POST',
        body: {
          title: title.trim(),
          message: message.trim(),
          audience,
          batchIds: audience === 'batches' ? batchIds : [],
          category,
          priority,
          status: targetStatus,
        },
      });
      showToast(targetStatus === 'published' ? 'Announcement published.' : 'Saved as draft.');
      setModalOpen(false);
      setTitle('');
      setMessage('');
      setAudience('all');
      setBatchIds([]);
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    } catch (err) {
      showToast(err.message || 'Unable to save announcement.');
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(id) {
    try {
      await apiFetch(`/announcements/${id}`, {
        method: 'PATCH',
        body: { status: 'archived' },
      });
      showToast('Announcement archived.');
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    } catch (err) {
      showToast(err.message || 'Unable to archive announcement.');
    }
  }

  const items = announcementsQuery.data?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
            Communications
          </p>
          <h2 className="font-headline-lg text-headline-lg text-on-surface">Announcements</h2>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2.5 text-label-lg font-medium text-white hover:opacity-90"
        >
          <span className="material-symbols-outlined text-[18px]">campaign</span>
          Create Announcement
        </button>
      </div>

      <div className="inline-flex rounded-xl bg-surface-container-lowest p-1 shadow-sm">
        {['published', 'draft', 'archived', ''].map((st) => (
          <button
            key={st || 'all'}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-lg px-4 py-2 text-label-lg capitalize transition-colors ${
              statusFilter === st
                ? 'bg-primary-container font-semibold text-white'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {st || 'All'}
          </button>
        ))}
      </div>

      {announcementsQuery.isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-2xl bg-surface-container-lowest p-6" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl bg-surface-container-lowest p-12 text-center shadow-sm">
          <span className="material-symbols-outlined text-[40px] text-on-surface-variant">
            campaign
          </span>
          <p className="mt-2 text-body-md text-on-surface-variant">No announcements found.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((a) => (
            <div
              key={a._id}
              className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-headline-md text-headline-md text-on-surface">{a.title}</h3>
                    <StatusBadge status={a.status} />
                    <span className="rounded-full bg-primary-fixed px-2.5 py-0.5 text-label-sm capitalize text-on-primary-fixed-variant">
                      {a.audience}
                    </span>
                    <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-label-sm capitalize text-on-surface-variant">
                      {a.category}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-body-md text-on-surface-variant">
                    {a.message}
                  </p>
                  <p className="mt-3 text-body-sm text-on-surface-variant">
                    By {a.createdBy?.fullName || 'Admin'} · {formatDate(a.createdAt)}
                  </p>
                </div>

                {a.status !== 'archived' && (
                  <button
                    type="button"
                    onClick={() => handleArchive(a._id)}
                    className="rounded-lg px-3 py-1.5 text-label-md text-on-surface-variant hover:bg-surface-container-high"
                  >
                    Archive
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create New Announcement"
        maxWidth="max-w-xl"
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Mid-Term Exam Schedule"
              className={inputCls}
            />
          </div>

          <div>
            <label className="mb-2 block text-label-md text-on-surface-variant">
              Target Audience
            </label>
            <div className="flex flex-wrap gap-2">
              {AUDIENCES.map((aud) => (
                <button
                  key={aud.key}
                  type="button"
                  onClick={() => setAudience(aud.key)}
                  className={`rounded-full px-3.5 py-1.5 text-label-md transition-colors ${
                    audience === aud.key
                      ? 'bg-primary-container text-white'
                      : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                  }`}
                >
                  {aud.label}
                </button>
              ))}
            </div>
          </div>

          {audience === 'batches' && (
            <div>
              <label className="mb-2 block text-label-md text-on-surface-variant">
                Select Batches
              </label>
              <div className="flex flex-wrap gap-2">
                {(batchesQuery.data?.items || []).map((b) => {
                  const checked = batchIds.includes(b._id);
                  return (
                    <label
                      key={b._id}
                      className="inline-flex items-center gap-2 rounded-lg border border-outline-variant px-3 py-1.5 text-body-sm"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setBatchIds((prev) =>
                            checked ? prev.filter((id) => id !== b._id) : [...prev, b._id]
                          )
                        }
                      />
                      <span>{b.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <label className="mb-2 block text-label-md text-on-surface-variant">Category</label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`rounded-full px-3 py-1 text-label-md capitalize ${
                      category === cat
                        ? 'bg-tertiary-fixed text-on-tertiary-fixed-variant'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-label-md text-on-surface-variant">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className={inputCls}
              >
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-label-md text-on-surface-variant">Message (Markdown)</label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => insertMarkdown('**bold**')}
                  className="rounded px-2 py-0.5 text-label-md font-bold text-on-surface-variant hover:bg-surface-container"
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => insertMarkdown('*italic*')}
                  className="rounded px-2 py-0.5 text-label-md italic text-on-surface-variant hover:bg-surface-container"
                >
                  I
                </button>
                <button
                  type="button"
                  onClick={() => insertMarkdown('\n- Item')}
                  className="rounded px-2 py-0.5 text-label-md text-on-surface-variant hover:bg-surface-container"
                >
                  List
                </button>
              </div>
            </div>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write your announcement..."
              className={inputCls}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => handleCreate('draft')}
              disabled={saving}
              className="rounded-lg border border-outline-variant bg-white px-4 py-2 text-label-lg"
            >
              Save Draft
            </button>
            <button
              type="button"
              onClick={() => handleCreate('published')}
              disabled={saving}
              className="rounded-lg bg-primary-container px-4 py-2 text-label-lg font-medium text-white disabled:opacity-60"
            >
              {saving ? 'Publishing...' : 'Publish'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
