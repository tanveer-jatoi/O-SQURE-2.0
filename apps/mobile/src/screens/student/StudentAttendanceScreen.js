import { useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client';
import { colors, fonts, radii, spacing } from '../../theme';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getCurrentMonth() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function shiftMonth(monthStr, delta) {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function buildCalendarCells(monthStr, records) {
  const [y, m] = monthStr.split('-').map(Number);
  const firstDay = new Date(y, m - 1, 1).getDay();
  const daysInMonth = new Date(y, m, 0).getDate();

  const recordMap = {};
  for (const r of records || []) {
    recordMap[r.date] = r;
  }

  const cells = [];
  for (let i = 0; i < firstDay; i++) {
    cells.push({ key: `empty-${i}`, empty: true });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = `${monthStr}-${String(day).padStart(2, '0')}`;
    cells.push({
      key: dateKey,
      day,
      dateKey,
      record: recordMap[dateKey] || null,
    });
  }
  return cells;
}

function getStatusStyle(status) {
  switch (status) {
    case 'present':
      return { bg: '#dbe7ff', text: '#1f4fd8', dot: '#1f4fd8', label: 'P' };
    case 'late':
      return { bg: '#dbe7ff', text: '#1f4fd8', dot: '#1f4fd8', label: 'Late' };
    case 'absent':
      return { bg: '#fee2e2', text: '#ef4444', dot: '#ef4444', label: 'A' };
    case 'leave':
    case 'off':
      return { bg: '#e5e7eb', text: '#4b5563', dot: '#9ca3af', label: status === 'leave' ? 'L' : 'Off' };
    default:
      return { bg: '#f8fafc', text: colors.textMuted, dot: null, label: null };
  }
}

export function StudentAttendanceScreen({ navigation }) {
  const [month, setMonth] = useState(getCurrentMonth);

  const { data, isLoading, isError, refetch, isRefetching } = useQuery({
    queryKey: ['me-attendance', month],
    queryFn: () => api.get(`/me/attendance?month=${month}`),
  });

  const cells = useMemo(
    () => buildCalendarCells(month, data?.records),
    [month, data?.records]
  );

  const summary = data?.summary || { present: 0, late: 0, absent: 0, leave: 0, percentage: 0 };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.screenTitle}>Attendance</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />
        }
      >
        <View style={styles.monthSelector}>
          <TouchableOpacity
            onPress={() => setMonth((m) => shiftMonth(m, -1))}
            style={styles.monthArrow}
            accessibilityLabel="Previous month"
          >
            <Ionicons name="chevron-back" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.monthLabel}>{formatMonthLabel(month)}</Text>
          <TouchableOpacity
            onPress={() => setMonth((m) => shiftMonth(m, 1))}
            style={styles.monthArrow}
            accessibilityLabel="Next month"
          >
            <Ionicons name="chevron-forward" size={20} color={colors.text} />
          </TouchableOpacity>
        </View>

        {isLoading ? (
          <View style={styles.card}>
            <View style={styles.skeletonBar} />
            <View style={[styles.skeletonBar, { width: '75%', marginTop: 12 }]} />
            <View style={[styles.skeletonBar, { height: 180, marginTop: 16 }]} />
          </View>
        ) : isError ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>Could not load attendance for this month.</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={() => refetch()}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={styles.summaryRow}>
              <View style={[styles.summaryBox, { backgroundColor: '#dbe7ff' }]}>
                <Text style={[styles.summaryVal, { color: '#1f4fd8' }]}>{summary.present}</Text>
                <Text style={styles.summaryLbl}>Present</Text>
              </View>
              <View style={[styles.summaryBox, { backgroundColor: '#fee2e2' }]}>
                <Text style={[styles.summaryVal, { color: '#ef4444' }]}>{summary.absent}</Text>
                <Text style={styles.summaryLbl}>Absent</Text>
              </View>
              <View style={[styles.summaryBox, { backgroundColor: '#ebe7f8' }]}>
                <Text style={[styles.summaryVal, { color: colors.navy }]}>{summary.late}</Text>
                <Text style={styles.summaryLbl}>Late</Text>
              </View>
              <View style={[styles.summaryBox, { backgroundColor: '#ffe6d6' }]}>
                <Text style={[styles.summaryVal, { color: '#9a3412' }]}>{summary.percentage}%</Text>
                <Text style={styles.summaryLbl}>Rate</Text>
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.weekRow}>
                {WEEKDAYS.map((day) => (
                  <Text key={day} style={styles.weekDay}>
                    {day}
                  </Text>
                ))}
              </View>

              <View style={styles.grid}>
                {cells.map((cell) => {
                  if (cell.empty) {
                    return <View key={cell.key} style={styles.dayCellEmpty} />;
                  }
                  const st = getStatusStyle(cell.record?.status);
                  return (
                    <View
                      key={cell.key}
                      style={[styles.dayCell, { backgroundColor: st.bg }]}
                    >
                      <Text style={[styles.dayNum, { color: st.text }]}>{cell.day}</Text>
                      {st.label ? (
                        <Text style={[styles.dayTag, { color: st.text }]}>{st.label}</Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>

              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#1f4fd8' }]} />
                  <Text style={styles.legendText}>Present / Late</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#ef4444' }]} />
                  <Text style={styles.legendText}>Absent</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#9ca3af' }]} />
                  <Text style={styles.legendText}>Off / Leave</Text>
                </View>
              </View>
            </View>

            {(!data?.records || data.records.length === 0) && (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No attendance records for this month yet.</Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  screenTitle: {
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.text,
  },
  scrollContent: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
  monthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  monthArrow: {
    padding: 6,
  },
  monthLabel: {
    fontFamily: fonts.semiBold,
    fontSize: 15,
    color: colors.text,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    gap: 8,
  },
  summaryBox: {
    flex: 1,
    borderRadius: radii.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  summaryVal: {
    fontFamily: fonts.bold,
    fontSize: 18,
  },
  summaryLbl: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: spacing.sm,
  },
  weekDay: {
    width: '14.28%',
    textAlign: 'center',
    fontFamily: fonts.semiBold,
    fontSize: 12,
    color: colors.textMuted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellEmpty: {
    width: '14.28%',
    aspectRatio: 1,
    padding: 2,
  },
  dayCell: {
    width: '14.28%',
    aspectRatio: 1,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface,
  },
  dayNum: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
  },
  dayTag: {
    fontFamily: fonts.bold,
    fontSize: 9,
    marginTop: 1,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#eef2f6',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
  },
  emptyCard: {
    marginTop: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textMuted,
  },
  errorCard: {
    backgroundColor: colors.errorBg,
    borderRadius: radii.md,
    padding: spacing.md,
    alignItems: 'center',
  },
  errorText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.error,
    marginBottom: spacing.sm,
  },
  retryBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  retryText: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: colors.surface,
  },
  skeletonBar: {
    height: 20,
    backgroundColor: '#e5e7eb',
    borderRadius: 6,
  },
});
