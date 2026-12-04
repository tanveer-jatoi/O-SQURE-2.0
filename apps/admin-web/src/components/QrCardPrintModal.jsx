import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Modal } from './Modal.jsx';

/**
 * Renders CR80 (85.6mm x 54mm) printable QR cards for one or more people.
 * QR content is strictly the plain-text rollNo / employeeId.
 */
export function QrCardPrintModal({ isOpen, onClose, cards = [], title = 'Print QR Card' }) {
  const [qrMap, setQrMap] = useState({});

  useEffect(() => {
    if (!isOpen || cards.length === 0) return undefined;
    let cancelled = false;

    Promise.all(
      cards.map(async (card) => {
        const dataUrl = await QRCode.toDataURL(String(card.code), {
          width: 240,
          margin: 1,
          errorCorrectionLevel: 'M',
        });
        return [card.code, dataUrl];
      })
    ).then((entries) => {
      if (!cancelled) {
        setQrMap(Object.fromEntries(entries));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen, cards]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidth="max-w-3xl">
      <div className="space-y-4">
        <div className="flex items-center justify-between no-print">
          <p className="text-body-sm text-on-surface-variant">
            CR80 ID card format (85.6 × 54 mm). {cards.length} card{cards.length === 1 ? '' : 's'}{' '}
            ready to print.
          </p>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2 text-label-lg font-medium text-white hover:opacity-90"
          >
            <span className="material-symbols-outlined text-[18px]">print</span>
            Print Card{cards.length === 1 ? '' : 's'}
          </button>
        </div>

        <div className="print-qr-sheet grid grid-cols-1 gap-4 sm:grid-cols-2">
          {cards.map((card) => (
            <div
              key={card.code}
              className="print-qr-card flex h-[54mm] w-[85.6mm] items-center justify-between rounded-xl border border-outline-variant bg-white p-3.5 shadow-sm"
            >
              <div className="flex h-full min-w-0 flex-1 flex-col justify-between pr-2">
                <div className="flex items-center gap-2">
                  <img src="/favicon.svg" alt="Osqure" className="h-6 w-6 shrink-0" />
                  <span className="text-[12px] font-bold tracking-tight text-on-surface">
                    Osqure
                  </span>
                </div>

                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    {card.roleLabel || 'Student ID'}
                  </p>
                  <p className="truncate text-[14px] font-bold text-on-surface">{card.fullName}</p>
                  {card.subtitle && (
                    <p className="truncate text-[11px] text-on-surface-variant">{card.subtitle}</p>
                  )}
                </div>

                <div className="rounded-md bg-surface-container-low px-2 py-1">
                  <p className="font-mono text-[12px] font-bold tracking-wide text-primary">
                    {card.code}
                  </p>
                </div>
              </div>

              <div className="flex h-[34mm] w-[34mm] shrink-0 items-center justify-center rounded-lg border border-outline-variant/60 bg-white p-1">
                {qrMap[card.code] ? (
                  <img
                    src={qrMap[card.code]}
                    alt={`QR for ${card.code}`}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="h-full w-full animate-pulse rounded bg-surface-container" />
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}
