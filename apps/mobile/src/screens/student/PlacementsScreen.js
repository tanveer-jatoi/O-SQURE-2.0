import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../../api/client';
import { colors, fonts, radii, spacing } from '../../theme';

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function PlacementsScreen({ navigation }) {
  const noticesQuery = useQuery({
    queryKey: ['me-announcements'],
    queryFn: () => apiRequest('/me/announcements'),
  });

  const items = (noticesQuery.data?.items || []).filter((n) => n.category === 'placement');

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View>
          <Text style={styles.headerTitle}>Placements</Text>
          <Text style={styles.headerSubtitle}>Job and internship updates</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={noticesQuery.isRefetching}
            onRefresh={() => noticesQuery.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        {noticesQuery.isLoading ? (
          <>
            <View style={styles.skeletonCard} />
            <View style={styles.skeletonCard} />
          </>
        ) : noticesQuery.isError ? (
          <View style={styles.stateCard}>
            <Ionicons name="alert-circle-outline" size={32} color={colors.error} />
            <Text style={styles.errorText}>
              {noticesQuery.error?.message || 'Unable to load placements.'}
            </Text>
            <Pressable onPress={() => noticesQuery.refetch()} style={styles.retryBtn}>
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.stateCard}>
            <Ionicons name="briefcase-outline" size={36} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No placements yet</Text>
            <Text style={styles.emptySubtitle}>
              Placement and career announcements will appear here.
            </Text>
          </View>
        ) : (
          items.map((item) => (
            <View key={item._id} style={styles.card}>
              <Text style={styles.dateText}>{formatDate(item.createdAt)}</Text>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.message}>{item.message}</Text>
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
  dateText: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginBottom: 4 },
  title: { fontFamily: fonts.bold, fontSize: 16, color: colors.text, marginBottom: 4 },
  message: { fontFamily: fonts.regular, fontSize: 14, color: colors.textMuted, lineHeight: 20 },
});
