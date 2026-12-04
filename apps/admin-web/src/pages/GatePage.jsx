import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api.js';

function playBeep(success = true) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = success ? 880 : 320;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close().catch(() => {});
    }, 120);
  } catch {
    // Ignore audio context restrictions
  }
}

const CARD_THEMES = {
  present: {
    wrap: 'border-primary-container/30 bg-white',
    badge: 'bg-primary-fixed text-on-primary-fixed-variant',
    label: 'Present',
  },
  late: {
    wrap: 'border-tertiary-container/40 bg-white',
    badge: 'bg-tertiary-fixed text-on-tertiary-fixed-variant',
    label: 'Late',
  },
  already: {
    wrap: 'border-outline-variant bg-white',
    badge: 'bg-surface-container text-on-surface-variant',
    label: 'Already marked',
  },
  error: {
    wrap: 'border-error/40 bg-white',
    badge: 'bg-error-container text-on-error-container',
    label: 'Not found / inactive',
  },
};

export function GatePage() {
  const inputRef = useRef(null);
  const timerRef = useRef(null);
  const [buffer, setBuffer] = useState('');
  const [todayCount, setTodayCount] = useState(0);
  const [lastScan, setLastScan] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    inputRef.current?.focus();
    apiFetch('/attendance')
      .then((res) => {
        if (typeof res?.todayTotal === 'number') setTodayCount(res.todayTotal);
      })
      .catch(() => {});

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function keepFocus() {
    inputRef.current?.focus();
  }

  function showCard(card) {
    if (timerRef.current) clearTimeout(timerRef.current);
    setLastScan(card);
    timerRef.current = setTimeout(() => {
      setLastScan(null);
    }, 3000);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const code = buffer.trim();
    setBuffer('');
    if (!code || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const res = await apiFetch('/attendance/scan', {
        method: 'POST',
        body: { code },
      });

      if (typeof res.todayCount === 'number') {
        setTodayCount(res.todayCount);
      }

      if (res.alreadyMarked) {
        playBeep(true);
        showCard({
          kind: 'already',
          fullName: res.person?.fullName || code,
          code: res.person?.code || code,
          time: res.time,
          statusText: res.message,
        });
      } else {
        playBeep(true);
        showCard({
          kind: res.status === 'late' ? 'late' : 'present',
          fullName: res.person?.fullName || code,
          code: res.person?.code || code,
          time: res.time,
          statusText: res.status === 'late' ? 'Late' : 'Present',
        });
      }
    } catch (err) {
      playBeep(false);
      showCard({
        kind: 'error',
        fullName: err.message || 'Not found / inactive',
        code,
        time: new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'Asia/Karachi',
        }),
        statusText: err.message || 'Not found / inactive',
      });
    } finally {
      setIsSubmitting(false);
      keepFocus();
    }
  }

  const theme = lastScan ? CARD_THEMES[lastScan.kind] || CARD_THEMES.error : null;

  return (
    <div
      onClick={keepFocus}
      className="osqure-login-bg flex min-h-screen flex-col justify-between px-6 py-6 text-on-surface"
    >
      {/* Hidden-but-focused scanner input */}
      <form onSubmit={handleSubmit} className="sr-only">
        <input
          ref={inputRef}
          type="text"
          value={buffer}
          onChange={(e) => setBuffer(e.target.value)}
          onBlur={() => setTimeout(keepFocus, 50)}
          autoFocus
          aria-label="QR Scanner Input"
        />
      </form>

      <header className="mx-auto flex w-full max-w-4xl items-center justify-between">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" alt="Osqure" className="h-9 w-9" />
          <div>
            <p className="font-headline-sm text-headline-sm text-on-surface">Osqure Gate</p>
            <p className="text-body-sm text-on-surface-variant">Reception QR Attendance</p>
          </div>
        </div>

        <Link
          to="/attendance"
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/90 px-3.5 py-2 text-label-md text-on-surface shadow-sm hover:bg-white"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          Back to Attendance
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center py-8">
        {lastScan && theme ? (
          <div
            className={`w-full rounded-3xl border-2 p-8 text-center shadow-xl transition-all sm:p-12 ${theme.wrap}`}
          >
            <span
              className={`inline-flex items-center rounded-full px-4 py-1.5 text-[15px] font-semibold ${theme.badge}`}
            >
              {lastScan.statusText}
            </span>

            <h1 className="mt-5 text-[36px] font-bold leading-tight text-on-surface sm:text-[48px]">
              {lastScan.fullName}
            </h1>

            <p className="mt-3 font-mono text-[20px] font-semibold text-primary-container">
              {lastScan.code}
            </p>

            <p className="mt-2 text-body-lg text-on-surface-variant">
              Time: <strong className="tabular-nums text-on-surface">{lastScan.time}</strong>
            </p>
          </div>
        ) : (
          <div className="w-full rounded-3xl bg-white/90 p-10 text-center shadow-sm backdrop-blur">
            <span className="material-symbols-outlined text-[56px] text-primary-container">
              qr_code_scanner
            </span>
            <h1 className="mt-3 font-headline-lg text-headline-lg text-on-surface">
              Ready to Scan
            </h1>
            <p className="mt-1 text-body-md text-on-surface-variant">
              Scan a student or teacher QR card with the reception scanner.
            </p>
          </div>
        )}
      </main>

      <footer className="mx-auto flex w-full max-w-4xl items-center justify-center">
        <div className="rounded-full bg-white/90 px-5 py-2 text-label-lg font-semibold text-on-surface shadow-sm tabular-nums">
          Today: {todayCount} scanned
        </div>
      </footer>
    </div>
  );
}
