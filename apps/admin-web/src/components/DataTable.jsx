export function DataTable({
  columns,
  rows = [],
  isLoading = false,
  isError = false,
  errorMessage = 'Failed to load records.',
  onRetry = null,
  searchValue = '',
  onSearchChange = null,
  searchPlaceholder = 'Search...',
  filterSlot = null,
  page = 1,
  totalPages = 1,
  totalItems = 0,
  onPageChange = null,
  emptyIcon = 'inbox',
  emptyTitle = 'No records found',
  emptyAction = null,
}) {
  return (
    <div className="overflow-hidden rounded-2xl bg-surface-container-lowest shadow-sm">
      {(onSearchChange || filterSlot) && (
        <div className="flex flex-col gap-3 border-b border-outline-variant/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          {onSearchChange && (
            <div className="relative w-full sm:max-w-xs">
              <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-on-surface-variant">
                search
              </span>
              <input
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg border border-outline-variant bg-white py-2 pl-9 pr-3 text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/15"
              />
            </div>
          )}
          {filterSlot && <div className="flex flex-wrap items-center gap-2">{filterSlot}</div>}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3 p-6">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-10 w-full animate-pulse rounded-lg bg-surface-container" />
          ))}
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <span className="material-symbols-outlined text-[36px] text-error">error</span>
          <p className="mt-2 text-body-md text-on-surface">{errorMessage}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 rounded-lg bg-primary-container px-4 py-2 text-label-lg text-white hover:opacity-90"
            >
              Retry
            </button>
          )}
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <span className="material-symbols-outlined text-[40px] text-on-surface-variant">
            {emptyIcon}
          </span>
          <p className="mt-2 text-body-md font-medium text-on-surface">{emptyTitle}</p>
          {emptyAction && <div className="mt-4">{emptyAction}</div>}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-[14px]">
            <thead className="sticky top-0 bg-surface-container-low text-label-md uppercase text-on-surface-variant">
              <tr>
                {columns.map((col) => (
                  <th key={col.key} className="whitespace-nowrap px-4 py-3 font-semibold">
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/50 bg-surface-container-lowest">
              {rows.map((row, idx) => (
                <tr
                  key={row._id || row.id || idx}
                  className="transition-colors hover:bg-surface-container-low/70"
                >
                  {columns.map((col) => (
                    <td key={col.key} className="whitespace-nowrap px-4 py-3 text-on-surface">
                      {col.render ? col.render(row) : row[col.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {onPageChange && totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-outline-variant/60 bg-surface-container-low/50 px-4 py-3 text-body-sm text-on-surface-variant">
          <span className="tabular-nums">
            Page <strong className="text-on-surface">{page}</strong> of{' '}
            <strong className="text-on-surface">{totalPages}</strong> ({totalItems} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              className="rounded-lg border border-outline-variant bg-white px-3 py-1.5 text-label-md text-on-surface hover:bg-surface-container-high disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
              className="rounded-lg border border-outline-variant bg-white px-3 py-1.5 text-label-md text-on-surface hover:bg-surface-container-high disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
