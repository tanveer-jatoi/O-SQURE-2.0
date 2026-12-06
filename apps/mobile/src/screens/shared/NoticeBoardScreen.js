import { useEffect } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../../api/client';
import { setLastSeenNoticeAt } from '../../auth/storage';
import { colors, fonts, radii, spacing } from '../../theme';

const PRIORITY_STYLES = {
  urgent: { label: 'Urgent', bg: colors.errorBg, text: colors.error },
  high: { label: 'High', bg: colors.peachBg, text: colors.peach },
  normal: { label: 'Normal', bg: colors.powder, text: colors.primary },
};

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function NoticeBoardScreen() {
  const isFocused = useIsFocused();
  const queryClient = useQueryClient();

  const noticesQuery = useQuery({
    queryKey: ['me-announcements'],
    queryFn: () => apiRequest('/me/announcements'),
  });

  const items = noticesQuery.data?.items || [];

  useEffect(() => {
    if (!isFocused || items.length === 0) return;
    const latest = items[0]?.createdAt;
    if (latest) {
      setLastSeenNoticeAt(latest).then(() => {
        queryClient.invalidateQueries({ queryKey: ['last-seen-notice'] });
      });
    }
  }, [isFocused, items, queryClient]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Notice Board</Text>
        <Text style={styles.headerSubtitle}>Announcements from school</Text>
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
            <View style={styles.skeletonCard} />
          </>
        ) : noticesQuery.isError ? (
          <View style={styles.stateCard}>
            <Ionicons name="alert-circle-outline" size={32} color={colors.error} />
            <Text style={styles.errorText}>
              {noticesQuery.error?.message || 'Unable to load announcements.'}
            </Text>
            <Pressable onPress={() => noticesQuery.refetch()} style={styles.retryBtn}>
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.stateCard}>
            <Ionicons name="notifications-outline" size={36} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No announcements yet</Text>
            <Text style={styles.emptySubtitle}>
              School notices and updates will appear here.
            </Text>
          </View>
        ) : (
          items.map((item) => {
            const pStyle = PRIORITY_STYLES[item.priority] || PRIORITY_STYLES.normal;
            return (
              <View key={item._id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={[styles.priorityChip, { backgroundColor: pStyle.bg }]}>
                    <Text style={[styles.priorityText, { color: pStyle.text }]}>
                      {pStyle.label}
                    </Text>
                  </View>
                  <Text style={styles.dateText}>{formatDate(item.createdAt)}</Text>
                </View>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.message}>{item.message}</Text>
              </View>
            );
          })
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
    shadowColor: '#14213d',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  priorityChip: {
    borderRadius: radii.full,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  priorityText: { fontFamily: fonts.semiBold, fontSize: 11 },
  dateText: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  title: { fontFamily: fonts.bold, fontSize: 16, color: colors.text, marginBottom: 4 },
  message: { fontFamily: fonts.regular, fontSize: 14, color: colors.textMuted, lineHeight: 20 },
});
