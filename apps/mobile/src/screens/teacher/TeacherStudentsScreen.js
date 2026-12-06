import { useEffect, useState } from 'react';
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

export function TeacherStudentsScreen({ navigation, route }) {
  const initialBatchId = route?.params?.batchId || '';
  const [selectedBatchId, setSelectedBatchId] = useState(initialBatchId);

  const batchesQuery = useQuery({
    queryKey: ['teacher-batches'],
    queryFn: () => apiRequest('/teacher/batches'),
  });

  const batches = batchesQuery.data?.items || [];

  useEffect(() => {
    if (!selectedBatchId && batches.length > 0) {
      setSelectedBatchId(batches[0]._id);
    }
  }, [batches, selectedBatchId]);

  const studentsQuery = useQuery({
    queryKey: ['teacher-batch-students', selectedBatchId],
    queryFn: () => apiRequest(`/teacher/batches/${selectedBatchId}/students`),
    enabled: Boolean(selectedBatchId),
  });

  const students = studentsQuery.data?.items || [];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View>
          <Text style={styles.headerTitle}>My Students</Text>
          <Text style={styles.headerSubtitle}>Students in your batches</Text>
        </View>
      </View>

      {batches.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.batchTabs}
          style={styles.batchTabsWrap}
        >
          {batches.map((b) => {
            const active = b._id === selectedBatchId;
            return (
              <Pressable
                key={b._id}
                onPress={() => setSelectedBatchId(b._id)}
                style={[styles.batchChip, active && styles.batchChipActive]}
              >
                <Text style={[styles.batchChipText, active && styles.batchChipTextActive]}>
                  {b.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={studentsQuery.isRefetching || batchesQuery.isRefetching}
            onRefresh={() => {
              batchesQuery.refetch();
              if (selectedBatchId) studentsQuery.refetch();
            }}
            tintColor={colors.primary}
          />
        }
      >
        {batchesQuery.isLoading || studentsQuery.isLoading ? (
          <>
            <View style={styles.skeletonCard} />
            <View style={styles.skeletonCard} />
            <View style={styles.skeletonCard} />
          </>
        ) : batchesQuery.isError || studentsQuery.isError ? (
          <View style={styles.stateCard}>
            <Ionicons name="alert-circle-outline" size={32} color={colors.error} />
            <Text style={styles.errorText}>
              {studentsQuery.error?.message ||
                batchesQuery.error?.message ||
                'Unable to load students.'}
            </Text>
            <Pressable
              onPress={() => {
                batchesQuery.refetch();
                if (selectedBatchId) studentsQuery.refetch();
              }}
              style={styles.retryBtn}
            >
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : batches.length === 0 ? (
          <View style={styles.stateCard}>
            <Ionicons name="people-outline" size={36} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No batches assigned</Text>
            <Text style={styles.emptySubtitle}>
              You need an assigned batch to view students.
            </Text>
          </View>
        ) : students.length === 0 ? (
          <View style={styles.stateCard}>
            <Ionicons name="people-outline" size={36} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No active students</Text>
            <Text style={styles.emptySubtitle}>
              There are no enrolled students in this batch yet.
            </Text>
          </View>
        ) : (
          students.map((s) => (
            <View key={s._id} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.infoCol}>
                  <Text style={styles.studentName}>{s.fullName}</Text>
                  <Text style={styles.rollNo}>{s.rollNo}</Text>
                </View>
                <View style={styles.attChips}>
                  <View style={[styles.attChip, { backgroundColor: colors.powder }]}>
                    <Text style={[styles.attText, { color: colors.primary }]}>
                      P: {s.monthAttendance?.present ?? 0}
                    </Text>
                  </View>
                  <View style={[styles.attChip, { backgroundColor: colors.errorBg }]}>
                    <Text style={[styles.attText, { color: colors.error }]}>
                      A: {s.monthAttendance?.absent ?? 0}
                    </Text>
                  </View>
                </View>
              </View>
              <View style={styles.detailsRow}>
                <Text style={styles.detailText}>Parent: {s.parentName || '—'}</Text>
                <Text style={styles.detailText}>Phone: {s.phone || '—'}</Text>
              </View>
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
  batchTabsWrap: { maxHeight: 48 },
  batchTabs: { paddingHorizontal: spacing.md, gap: 8, alignItems: 'center' },
  batchChip: {
    backgroundColor: colors.surface,
    borderRadius: radii.full,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.border,
  },
  batchChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  batchChipText: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
  batchChipTextActive: { color: '#ffffff', fontFamily: fonts.semiBold },
  scroll: { padding: spacing.md, paddingBottom: 40 },
  skeletonCard: {
    height: 88,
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
    marginBottom: spacing.sm,
    elevation: 2,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  infoCol: { flex: 1, paddingRight: spacing.sm },
  studentName: { fontFamily: fonts.bold, fontSize: 15, color: colors.text },
  rollNo: { fontFamily: fonts.medium, fontSize: 12, color: colors.primary, marginTop: 2 },
  attChips: { flexDirection: 'row', gap: 6 },
  attChip: { borderRadius: radii.full, paddingHorizontal: 9, paddingVertical: 3 },
  attText: { fontFamily: fonts.semiBold, fontSize: 11 },
  detailsRow: { marginTop: spacing.sm, gap: 2 },
  detailText: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
});
