import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const inputCls =
  'w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/15';

export function SettingsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [dueDay, setDueDay] = useState(10);
  const [lateFineType, setLateFineType] = useState('flat');
  const [lateFineAmount, setLateFineAmount] = useState(0);
  const [officialCheckIn, setOfficialCheckIn] = useState('09:00');
  const [graceMinutes, setGraceMinutes] = useState(10);
  const [absentCutoff, setAbsentCutoff] = useState('23:00');
  const [offDays, setOffDays] = useState(['Sun']);
  const [rollNoPrefix, setRollNoPrefix] = useState('OSQ-');
  const [nextRollNo, setNextRollNo] = useState(1);
  const [saving, setSaving] = useState(false);

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiFetch('/settings'),
  });

  useEffect(() => {
    const s = settingsQuery.data?.settings;
    if (!s) return;
    setDueDay(s.dueDay ?? 10);
    setLateFineType(s.lateFine?.type || 'flat');
    setLateFineAmount(s.lateFine?.amount ?? 0);
    setOfficialCheckIn(s.officialCheckIn || '09:00');
    setGraceMinutes(s.graceMinutes ?? 10);
    setAbsentCutoff(s.absentCutoff || '23:00');
    setOffDays(s.offDays || ['Sun']);
    setRollNoPrefix(s.rollNoPrefix || 'OSQ-');
    setNextRollNo(s.nextRollNo ?? 1);
  }, [settingsQuery.data]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/settings', {
        method: 'PATCH',
        body: {
          dueDay: Number(dueDay),
          lateFine: {
            type: lateFineType,
            amount: Number(lateFineAmount),
          },
          officialCheckIn,
          graceMinutes: Number(graceMinutes),
          absentCutoff,
          offDays,
          rollNoPrefix: rollNoPrefix.trim(),
          nextRollNo: Number(nextRollNo),
        },
      });
      showToast('Settings saved.');
      queryClient.invalidateQueries({ queryKey: ['settings'] });
    } catch (err) {
      showToast(err.message || 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  }

  if (settingsQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-surface-container-lowest p-6" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
          Configuration
        </p>
        <h2 className="font-headline-lg text-headline-lg text-on-surface">System Settings</h2>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-6 rounded-2xl bg-surface-container-lowest p-6 shadow-sm md:grid-cols-2"
      >
        <div>
          <label className="mb-1 block text-label-md text-on-surface-variant">
            Fee Due Day (1–28)
          </label>
          <input
            type="number"
            min="1"
            max="28"
            value={dueDay}
            onChange={(e) => setDueDay(e.target.value)}
            className={inputCls}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">
              Late Fine Type
            </label>
            <select
              value={lateFineType}
              onChange={(e) => setLateFineType(e.target.value)}
              className={inputCls}
            >
              <option value="flat">Flat (PKR)</option>
              <option value="perDay">Per Day (PKR)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-label-md text-on-surface-variant">
              Late Fine Amount (PKR)
            </label>
            <input
              type="number"
              min="0"
              value={lateFineAmount}
              onChange={(e) => setLateFineAmount(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-label-md text-on-surface-variant">
            Official Check-In Time
          </label>
          <input
            type="time"
            value={officialCheckIn}
            onChange={(e) => setOfficialCheckIn(e.target.value)}
            className={inputCls}
          />
        </div>

        <div>
          <label className="mb-1 block text-label-md text-on-surface-variant">
            Grace Period (minutes)
          </label>
          <input
            type="number"
            min="0"
            max="120"
            value={graceMinutes}
            onChange={(e) => setGraceMinutes(e.target.value)}
            className={inputCls}
          />
        </div>

        <div>
          <label className="mb-1 block text-label-md text-on-surface-variant">
            Absent Cut-off Time
          </label>
          <input
            type="time"
            value={absentCutoff}
            onChange={(e) => setAbsentCutoff(e.target.value)}
            className={inputCls}
          />
        </div>

        <div>
          <label className="mb-2 block text-label-md text-on-surface-variant">Off Days</label>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((day) => {
              const active = offDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() =>
                    setOffDays((prev) =>
                      active ? prev.filter((d) => d !== day) : [...prev, day]
                    )
                  }
                  className={`rounded-lg px-3 py-1.5 text-label-md ${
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

        <div>
          <label className="mb-1 block text-label-md text-on-surface-variant">
            New Roll Number Prefix
          </label>
          <input
            type="text"
            value={rollNoPrefix}
            onChange={(e) => setRollNoPrefix(e.target.value)}
            className={`${inputCls} font-mono`}
          />
        </div>

        <div>
          <label className="mb-1 block text-label-md text-on-surface-variant">
            Start of New Roll Number Series
          </label>
          <input
            type="number"
            min="1"
            value={nextRollNo}
            onChange={(e) => setNextRollNo(e.target.value)}
            className={`${inputCls} font-mono`}
          />
        </div>

        <div className="flex justify-end md:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-primary-container px-5 py-2.5 text-label-lg font-medium text-white hover:opacity-90 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
