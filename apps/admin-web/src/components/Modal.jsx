import { useEffect } from 'react';

export function Modal({ isOpen, onClose, title, subtitle = '', maxWidth = 'max-w-lg', children }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={`relative z-10 max-h-[90vh] w-full ${maxWidth} overflow-y-auto rounded-2xl bg-surface-container-lowest p-6 shadow-xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant/60 pb-4">
          <div>
            <h2 className="font-headline-md text-headline-md text-on-surface">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-body-sm text-on-surface-variant">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
            aria-label="Close modal"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
