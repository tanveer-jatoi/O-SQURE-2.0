import { useMemo } from 'react';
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

function getScoreColors(percentage) {
  if (percentage >= 75) return { bg: colors.successBg, text: colors.success };
  if (percentage >= 50) return { bg: colors.powder, text: colors.primary };
  return { bg: colors.peachBg, text: colors.peach };
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function StudentProgressScreen() {
  const marksQuery = useQuery({
    queryKey: ['me-marks'],
    queryFn: () => apiRequest('/me/marks'),
  });

  const grouped = useMemo(() => {
    const items = marksQuery.data?.items || [];
    const groups = new Map();
    for (const item of items) {
      const batchName = item.batch?.name || 'General';
      if (!groups.has(batchName)) {
        groups.set(batchName, []);
      }
      groups.get(batchName).push(item);
    }
    return Array.from(groups.entries()).map(([batchName, records]) => ({
      batchName,
      records,
    }));
  }, [marksQuery.data]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Progress</Text>
        <Text style={styles.headerSubtitle}>Test marks and results</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={marksQuery.isRefetching}
            onRefresh={() => marksQuery.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        {marksQuery.isLoading ? (
          <>
            <View style={styles.skeletonCard} />
            <View style={styles.skeletonCard} />
            <View style={styles.skeletonCard} />
          </>
        ) : marksQuery.isError ? (
          <View style={styles.stateCard}>
            <Ionicons name="alert-circle-outline" size={32} color={colors.error} />
            <Text style={styles.errorText}>
              {marksQuery.error?.message || 'Unable to load marks.'}
            </Text>
            <Pressable onPress={() => marksQuery.refetch()} style={styles.retryBtn}>
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : grouped.length === 0 ? (
          <View style={styles.stateCard}>
            <Ionicons name="stats-chart-outline" size={36} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No marks yet</Text>
            <Text style={styles.emptySubtitle}>
              Your test results will appear here once your teacher enters them.
            </Text>
          </View>
        ) : (
          grouped.map((group) => (
            <View key={group.batchName} style={styles.group}>
              <Text style={styles.groupTitle}>{group.batchName}</Text>
              {group.records.map((item) => {
                const badge = getScoreColors(item.percentage ?? 0);
                return (
                  <View key={item._id} style={styles.card}>
                    <View style={styles.cardLeft}>
                      <Text style={styles.testTitle}>{item.title}</Text>
                      <Text style={styles.testDate}>{formatDate(item.date)}</Text>
                    </View>
                    <View style={styles.cardRight}>
                      <Text style={styles.scoreText}>
                        {item.obtainedMarks} / {item.totalMarks}
                      </Text>
                      <View style={[styles.pctChip, { backgroundColor: badge.bg }]}>
                        <Text style={[styles.pctText, { color: badge.text }]}>
                          {item.percentage}%
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  headerTitle: { fontFamily: fonts.bold, fontSize: 22, color: colors.text },
  headerSubtitle: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, marginTop: 2 },
  scroll: { padding: spacing.md, paddingBottom: 40 },
  skeletonCard: {
    height: 76,
    borderRadius: radii.card,
    backgroundColor: colors.powder,
    marginBottom: spacing.sm,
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
    marginTop: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: radii.sm,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  retryText: { fontFamily: fonts.semiBold, fontSize: 13, color: '#ffffff' },
  emptyTitle: { fontFamily: fonts.semiBold, fontSize: 16, color: colors.text, marginTop: 4 },
  emptySubtitle: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
  },
  group: { marginBottom: spacing.md },
  groupTitle: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.navy,
    marginBottom: spacing.xs,
    paddingHorizontal: 4,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#14213d',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardLeft: { flex: 1, paddingRight: spacing.sm },
  testTitle: { fontFamily: fonts.semiBold, fontSize: 15, color: colors.text },
  testDate: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 3 },
  cardRight: { alignItems: 'flex-end', gap: 4 },
  scoreText: { fontFamily: fonts.bold, fontSize: 15, color: colors.text },
  pctChip: {
    borderRadius: radii.full,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  pctText: { fontFamily: fonts.semiBold, fontSize: 12 },
});
