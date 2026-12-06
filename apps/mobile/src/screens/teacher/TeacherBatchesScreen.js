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

export function TeacherBatchesScreen({ navigation }) {
  const batchesQuery = useQuery({
    queryKey: ['teacher-batches'],
    queryFn: () => apiRequest('/teacher/batches'),
  });

  const items = batchesQuery.data?.items || [];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View>
          <Text style={styles.headerTitle}>My Batches</Text>
          <Text style={styles.headerSubtitle}>Assigned active batches</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={batchesQuery.isRefetching}
            onRefresh={() => batchesQuery.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        {batchesQuery.isLoading ? (
          <>
            <View style={styles.skeletonCard} />
            <View style={styles.skeletonCard} />
          </>
        ) : batchesQuery.isError ? (
          <View style={styles.stateCard}>
            <Ionicons name="alert-circle-outline" size={32} color={colors.error} />
            <Text style={styles.errorText}>
              {batchesQuery.error?.message || 'Unable to load batches.'}
            </Text>
            <Pressable onPress={() => batchesQuery.refetch()} style={styles.retryBtn}>
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.stateCard}>
            <Ionicons name="albums-outline" size={36} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No batches assigned</Text>
            <Text style={styles.emptySubtitle}>
              Your assigned batches will appear here.
            </Text>
          </View>
        ) : (
          items.map((b) => (
            <Pressable
              key={b._id}
              onPress={() =>
                navigation.navigate('TeacherStudents', { batchId: b._id, batchName: b.name })
              }
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              <View style={styles.cardTop}>
                <View style={styles.titleWrap}>
                  <Text style={styles.batchName}>{b.name}</Text>
                  {b.courseName ? <Text style={styles.courseName}>{b.courseName}</Text> : null}
                </View>
                <View style={styles.countChip}>
                  <Text style={styles.countText}>{b.studentCount} students</Text>
                </View>
              </View>

              <View style={styles.metaRow}>
                <View style={styles.metaItem}>
                  <Ionicons name="calendar-outline" size={14} color={colors.textMuted} />
                  <Text style={styles.metaText}>
                    {b.days?.length ? b.days.join(', ') : 'Schedule not set'}
                  </Text>
                </View>
                {b.startTime ? (
                  <View style={styles.metaItem}>
                    <Ionicons name="time-outline" size={14} color={colors.textMuted} />
                    <Text style={styles.metaText}>
                      {b.startTime}
                      {b.endTime ? ` – ${b.endTime}` : ''}
                    </Text>
                  </View>
                ) : null}
                {b.room ? (
                  <View style={styles.metaItem}>
                    <Ionicons name="location-outline" size={14} color={colors.textMuted} />
                    <Text style={styles.metaText}>{b.room}</Text>
                  </View>
                ) : null}
              </View>
            </Pressable>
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
  scroll: { padding: spacing.md, paddingBottom: 40 },
  skeletonCard: {
    height: 110,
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
  pressed: { opacity: 0.85 },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleWrap: { flex: 1 },
  batchName: { fontFamily: fonts.bold, fontSize: 16, color: colors.text },
  courseName: { fontFamily: fonts.medium, fontSize: 13, color: colors.primary, marginTop: 2 },
  countChip: {
    backgroundColor: colors.powder,
    borderRadius: radii.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  countText: { fontFamily: fonts.semiBold, fontSize: 12, color: colors.primary },
  metaRow: { marginTop: spacing.sm, gap: 6 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
});
