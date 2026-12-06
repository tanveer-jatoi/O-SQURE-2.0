import { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../../api/client';
import { colors, fonts, radii, spacing } from '../../theme';

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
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

function formatPkr(amount) {
  return `Rs. ${Math.round(Number(amount) || 0).toLocaleString('en-PK')}`;
}

function Row({ label, value, bold }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, bold && styles.rowBold]}>{label}</Text>
      <Text style={[styles.rowValue, bold && styles.rowBold]}>{value}</Text>
    </View>
  );
}

export function TeacherSalaryScreen({ navigation }) {
  const [month, setMonth] = useState(getCurrentMonth);

  const salaryQuery = useQuery({
    queryKey: ['me-salary', month],
    queryFn: () => apiRequest(`/me/salary?month=${month}`),
  });

  const data = salaryQuery.data;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View>
          <Text style={styles.headerTitle}>My Salary</Text>
          <Text style={styles.headerSubtitle}>Monthly salary breakdown</Text>
        </View>
      </View>

      <View style={styles.monthBar}>
        <Pressable onPress={() => setMonth((m) => shiftMonth(m, -1))} style={styles.monthArrow}>
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </Pressable>
        <Text style={styles.monthLabel}>{formatMonthLabel(month)}</Text>
        <Pressable onPress={() => setMonth((m) => shiftMonth(m, 1))} style={styles.monthArrow}>
          <Ionicons name="chevron-forward" size={20} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={salaryQuery.isRefetching}
            onRefresh={() => salaryQuery.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        {salaryQuery.isLoading ? (
          <View style={styles.skeletonCard} />
        ) : salaryQuery.isError ? (
          <View style={styles.stateCard}>
            <Ionicons name="alert-circle-outline" size={32} color={colors.error} />
            <Text style={styles.errorText}>
              {salaryQuery.error?.message || 'Unable to load salary details.'}
            </Text>
            <Pressable onPress={() => salaryQuery.refetch()} style={styles.retryBtn}>
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.netTop}>
              <View>
                <Text style={styles.netLabel}>Net Salary</Text>
                <Text style={styles.netValue}>{formatPkr(data?.net)}</Text>
              </View>
              <View
                style={[
                  styles.statusChip,
                  { backgroundColor: data?.isPaid ? colors.successBg : colors.peachBg },
                ]}
              >
                <Text
                  style={[
                    styles.statusText,
                    { color: data?.isPaid ? colors.success : colors.peach },
                  ]}
                >
                  {data?.isPaid ? 'Paid' : 'Unpaid'}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <Row label="Working Days" value={String(data?.workingDays ?? 0)} />
            <Row label="Late Days" value={String(data?.lateDays ?? 0)} />
            <Row label="Absent Days" value={String(data?.absentDays ?? 0)} />
            <Row label="Deducted Days" value={String(data?.deductedDays ?? 0)} />

            <View style={styles.divider} />

            <Row label="Gross Salary" value={formatPkr(data?.gross)} />
            <Row label="Deduction" value={`- ${formatPkr(data?.deduction)}`} />
            <Row label="Net Payable" value={formatPkr(data?.net)} bold />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontFamily: fonts.bold, fontSize: 20, color: colors.text },
  headerSubtitle: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: spacing.md,
    marginBottom: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
  },
  monthArrow: { padding: 6 },
  monthLabel: { fontFamily: fonts.semiBold, fontSize: 15, color: colors.text },
  scroll: { padding: spacing.md, paddingBottom: 40 },
  skeletonCard: {
    height: 260,
    borderRadius: radii.card,
    backgroundColor: colors.powder,
  },
  stateCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.lg,
    alignItems: 'center',
    gap: 8,
  },
  errorText: { fontFamily: fonts.medium, fontSize: 14, color: colors.error, textAlign: 'center' },
  retryBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.sm,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  retryText: { fontFamily: fonts.semiBold, fontSize: 13, color: '#ffffff' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.lg,
    elevation: 2,
  },
  netTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  netLabel: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  netValue: { fontFamily: fonts.bold, fontSize: 26, color: colors.navy, marginTop: 2 },
  statusChip: { borderRadius: radii.full, paddingHorizontal: 12, paddingVertical: 5 },
  statusText: { fontFamily: fonts.semiBold, fontSize: 12 },
  divider: { height: 1, backgroundColor: colors.background, marginVertical: spacing.md },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  rowLabel: { fontFamily: fonts.regular, fontSize: 14, color: colors.textMuted },
  rowValue: { fontFamily: fonts.medium, fontSize: 14, color: colors.text },
  rowBold: { fontFamily: fonts.bold, fontSize: 15, color: colors.text },
});
