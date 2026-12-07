import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate } from '../lib/formatters.js';
import { DataTable } from '../components/DataTable.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

const TICKET_TYPES = [
  { value: '', label: 'All Types' },
  { value: 'feedback', label: 'Feedback' },
  { value: 'query', label: 'Query' },
  { value: 'request', label: 'Request' },
  { value: 'suggestion', label: 'Suggestion' },
  { value: 'complaint', label: 'Complaint' },
  { value: 'support', label: 'Support' },
];

const TICKET_STATUSES = [
  { value: '', label: 'All Statuses' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

export function TicketsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const ticketsQuery = useQuery({
    queryKey: ['tickets', page, search, typeFilter, statusFilter],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('search', search.trim());
      if (typeFilter) params.set('type', typeFilter);
      if (statusFilter) params.set('status', statusFilter);
      return apiFetch(`/tickets?${params.toString()}`);
    },
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });

  const detailQuery = useQuery({
    queryKey: ['ticket', selectedId],
    queryFn: () => apiFetch(`/tickets/${selectedId}`),
    enabled: Boolean(selectedId),
  });

  const selectedTicket = detailQuery.data?.ticket;

  async function handleReply(e) {
    e.preventDefault();
    if (!replyText.trim() || !selectedId) return;
    setSendingReply(true);
    try {
      await apiFetch(`/tickets/${selectedId}/replies`, {
        method: 'POST',
        body: { message: replyText.trim() },
      });
      setReplyText('');
      showToast('Reply sent.');
      queryClient.invalidateQueries({ queryKey: ['ticket', selectedId] });
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
    } catch (err) {
      showToast(err.message || 'Unable to send reply.');
    } finally {
      setSendingReply(false);
    }
  }

  async function handleStatusChange(newStatus) {
    if (!selectedId) return;
    setUpdatingStatus(true);
    try {
      await apiFetch(`/tickets/${selectedId}`, {
        method: 'PATCH',
        body: { status: newStatus },
      });
      showToast('Ticket status updated.');
      queryClient.invalidateQueries({ queryKey: ['ticket', selectedId] });
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
    } catch (err) {
      showToast(err.message || 'Unable to update status.');
    } finally {
      setUpdatingStatus(false);
    }
  }

  const columns = [
    {
      key: 'type',
      header: 'Type',
      render: (t) => (
        <span className="inline-flex rounded-full bg-surface-container-high px-2.5 py-0.5 text-label-sm font-medium capitalize text-on-surface">
          {t.type}
        </span>
      ),
    },
    {
      key: 'student',
      header: 'Student',
      render: (t) => (
        <div>
          <p className="font-medium text-on-surface">{t.studentId?.fullName || '—'}</p>
          <p className="font-mono text-[12px] text-on-surface-variant">
            {t.studentId?.rollNo || ''}
          </p>
        </div>
      ),
    },
    {
      key: 'subject',
      header: 'Subject',
      render: (t) => <span className="font-medium text-on-surface">{t.subject}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (t) => <StatusBadge status={t.status} />,
    },
    {
      key: 'createdAt',
      header: 'Date',
      render: (t) => formatDate(t.createdAt),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (t) => (
        <button
          type="button"
          onClick={() => setSelectedId(t._id)}
          className="rounded-lg px-2.5 py-1 text-label-md font-medium text-primary-container hover:bg-primary-container/10"
        >
          Open
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
          Student Support
        </p>
        <h2 className="font-headline-lg text-headline-lg text-on-surface">Tickets</h2>
      </div>

      <DataTable
        columns={columns}
        rows={ticketsQuery.data?.items || []}
        isLoading={ticketsQuery.isLoading}
        isError={ticketsQuery.isError}
        errorMessage={ticketsQuery.error?.message}
        onRetry={() => ticketsQuery.refetch()}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search subject, student name, or roll no..."
        filterSlot={
          <div className="flex flex-wrap gap-2">
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-outline-variant bg-white px-3 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none"
            >
              {TICKET_TYPES.map((opt) => (
                <option key={opt.value || 'all'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-outline-variant bg-white px-3 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none"
            >
              {TICKET_STATUSES.map((opt) => (
                <option key={opt.value || 'all'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        }
        page={ticketsQuery.data?.meta?.page || 1}
        totalPages={ticketsQuery.data?.meta?.totalPages || 1}
        totalItems={ticketsQuery.data?.meta?.total || 0}
        onPageChange={setPage}
        emptyIcon="support_agent"
        emptyTitle="No tickets found"
      />

      {selectedId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="flex h-full w-full max-w-lg flex-col bg-surface-container-lowest shadow-xl">
            <div className="flex items-center justify-between border-b border-outline-variant/50 px-6 py-4">
              <div>
                <h3 className="font-headline-md text-headline-md text-on-surface">
                  {selectedTicket?.subject || 'Ticket Details'}
                </h3>
                {selectedTicket?.studentId && (
                  <p className="text-body-sm text-on-surface-variant">
                    {selectedTicket.studentId.fullName} ({selectedTicket.studentId.rollNo}) ·{' '}
                    <span className="capitalize">{selectedTicket.type}</span>
                    {selectedTicket.rating ? ` · Rating: ${selectedTicket.rating}/5` : ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container-high"
                aria-label="Close drawer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {detailQuery.isLoading ? (
              <div className="flex-1 space-y-4 p-6">
                <div className="h-20 animate-pulse rounded-xl bg-surface-container" />
                <div className="h-24 animate-pulse rounded-xl bg-surface-container" />
              </div>
            ) : !selectedTicket ? (
              <div className="p-6 text-body-md text-error">Unable to load ticket.</div>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-outline-variant/40 bg-surface-container-low px-6 py-3">
                  <span className="text-label-md text-on-surface-variant">Status</span>
                  <select
                    value={selectedTicket.status}
                    disabled={updatingStatus}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="rounded-lg border border-outline-variant bg-white px-3 py-1.5 text-body-md text-on-surface focus:border-primary-container focus:outline-none"
                  >
                    {TICKET_STATUSES.filter((s) => s.value).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex-1 space-y-4 overflow-y-auto p-6">
                  <div className="rounded-xl bg-surface-container-low p-4">
                    <div className="mb-1 flex items-center justify-between text-label-sm text-on-surface-variant">
                      <span>{selectedTicket.studentId?.fullName || 'Student'}</span>
                      <span>{formatDate(selectedTicket.createdAt)}</span>
                    </div>
                    <p className="whitespace-pre-wrap text-body-md text-on-surface">
                      {selectedTicket.message}
                    </p>
                  </div>

                  {(selectedTicket.replies || []).map((rep) => {
                    const isAdmin = rep.role === 'admin';
                    return (
                      <div
                        key={rep._id}
                        className={`rounded-xl p-4 ${
                          isAdmin
                            ? 'ml-6 bg-primary-container/10'
                            : 'mr-6 bg-surface-container-low'
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between text-label-sm text-on-surface-variant">
                          <span className="font-medium capitalize">
                            {rep.byUserId?.fullName || rep.role} ({rep.role})
                          </span>
                          <span>{formatDate(rep.at)}</span>
                        </div>
                        <p className="whitespace-pre-wrap text-body-md text-on-surface">
                          {rep.message}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={handleReply}
                  className="border-t border-outline-variant/50 bg-surface-container-lowest p-4"
                >
                  <textarea
                    rows={3}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a reply to the student..."
                    maxLength={1000}
                    className="w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/15"
                  />
                  <div className="mt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={sendingReply || !replyText.trim()}
                      className="rounded-lg bg-primary-container px-4 py-2 text-label-lg font-medium text-white hover:opacity-90 disabled:opacity-60"
                    >
                      {sendingReply ? 'Sending...' : 'Send Reply'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
