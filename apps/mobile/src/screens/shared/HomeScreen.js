import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { getLastSeenNoticeAt } from '../../auth/storage';
import { STUDENT_TILES, TEACHER_TILES } from '../../config/tiles';
import { HomeHeader } from '../../components/HomeHeader';
import { colors, fonts, radii, spacing } from '../../theme';

const TINT_MAP = {
  powder: { bg: colors.powder, icon: colors.primary },
  lavender: { bg: colors.lavender, icon: colors.navy },
  peach: { bg: colors.peachBg, icon: colors.peach },
};

const ATTENDANCE_LABELS = {
  present: { label: 'Present', bg: colors.powder, text: colors.primary },
  late: { label: 'Late', bg: colors.peachBg, text: colors.peach },
  absent: { label: 'Absent', bg: colors.errorBg, text: colors.error },
  leave: { label: 'Leave', bg: colors.lavender, text: colors.textMuted },
  not_marked: { label: 'Not marked', bg: colors.lavender, text: colors.textMuted },
};

function formatPkr(amount) {
  return `Rs. ${Math.round(Number(amount) || 0).toLocaleString('en-PK')}`;
}

export function HomeScreen({ navigation }) {
  const { user } = useAuth();
  const isTeacher = user?.role === 'teacher';

  const homeQuery = useQuery({
    queryKey: ['me-home'],
    queryFn: () => apiRequest('/me/home'),
  });

  const lastSeenQuery = useQuery({
    queryKey: ['last-seen-notice'],
    queryFn: () => getLastSeenNoticeAt(),
  });

  const ticketsQuery = useQuery({
    queryKey: ['me-tickets'],
    queryFn: () => apiRequest('/me/tickets'),
    enabled: !isTeacher,
  });

  const unreadTicketTypes = new Set(
    (ticketsQuery.data?.items || []).filter((t) => t.studentUnread).map((t) => t.type)
  );

  const data = homeQuery.data;
  const hasUnread = Boolean(
    data?.latestAnnouncementDate &&
      (!lastSeenQuery.data || new Date(data.latestAnnouncementDate) > new Date(lastSeenQuery.data))
  );
  const tiles = (isTeacher ? TEACHER_TILES : STUDENT_TILES).filter((t) => t.enabled);

  const displayName = data?.name || user?.fullName || '';
  const displayCode = isTeacher
    ? data?.employeeId || ''
    : data?.rollNo || user?.loginId || '';

  const attMeta = ATTENDANCE_LABELS[data?.todayAttendanceStatus || 'not_marked'] || ATTENDANCE_LABELS.not_marked;

  function handleTilePress(tile) {
    if (tile.ticketType) {
      navigation.navigate('Tickets', { type: tile.ticketType, title: tile.label });
      return;
    }
    const routeMap = {
      NoticeBoard: 'Notification',
      Voucher: 'Voucher',
      Attendance: 'Attendance',
      Placements: 'Placements',
      FAQ: 'FAQ',
      MyBatches: 'TeacherBatches',
      MyStudents: 'TeacherStudents',
      Marks: 'Marks',
      MyAttendance: 'Attendance',
      MySalary: 'TeacherSalary',
    };
    navigation.navigate(routeMap[tile.key] || 'Notification');
  }

  return (
    <View style={styles.root}>
      <HomeHeader
        name={displayName}
        code={displayCode}
        hasUnread={hasUnread}
        onPressBell={() => navigation.navigate('Notification')}
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={homeQuery.isRefetching}
            onRefresh={() => homeQuery.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        {homeQuery.isLoading ? (
          <View style={styles.skeletonCard} />
        ) : homeQuery.isError ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>
              {homeQuery.error?.message || 'Unable to load home data.'}
            </Text>
            <Pressable onPress={() => homeQuery.refetch()} style={styles.retryBtn}>
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.todayCard}>
            <Text style={styles.todayTitle}>Today</Text>
            {isTeacher ? (
              <View style={styles.todayRow}>
                <View style={styles.todayItem}>
                  <Text style={styles.todayLabel}>Check-in</Text>
                  <Text style={styles.todayValue}>{data?.todayCheckInTime || 'Not marked'}</Text>
                </View>
                <View style={styles.todayItem}>
                  <Text style={styles.todayLabel}>Assigned Batches</Text>
                  <Text style={styles.todayValue}>{data?.batchCount ?? 0}</Text>
                </View>
              </View>
            ) : (
              <View style={styles.todayRow}>
                <View style={styles.todayItem}>
                  <Text style={styles.todayLabel}>Attendance</Text>
                  <View style={[styles.chip, { backgroundColor: attMeta.bg }]}>
                    <Text style={[styles.chipText, { color: attMeta.text }]}>{attMeta.label}</Text>
                  </View>
                </View>
                <View style={styles.todayItem}>
                  <Text style={styles.todayLabel}>Fee Due</Text>
                  <View
                    style={[
                      styles.chip,
                      {
                        backgroundColor:
                          (data?.totalFeeDue || 0) > 0 ? colors.peachBg : colors.successBg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color: (data?.totalFeeDue || 0) > 0 ? colors.peach : colors.success,
                        },
                      ]}
                    >
                      {formatPkr(data?.totalFeeDue || 0)}
                    </Text>
                  </View>
                </View>
              </View>
            )}
          </View>
        )}

        {/* 3-Column Tile Grid */}
        <View style={styles.grid}>
          {tiles.map((tile) => {
            const tint = TINT_MAP[tile.tint] || TINT_MAP.powder;
            const hasUnreadTile = Boolean(tile.ticketType && unreadTicketTypes.has(tile.ticketType));
            return (
              <Pressable
                key={tile.key}
                onPress={() => handleTilePress(tile)}
                style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
              >
                {hasUnreadTile ? <View style={styles.tileUnreadDot} /> : null}
                <View style={[styles.tileIconCircle, { backgroundColor: tint.bg }]}>
                  <Ionicons name={tile.icon} size={26} color={tint.icon} />
                </View>
                <Text style={styles.tileLabel} numberOfLines={2}>
                  {tile.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.md, paddingBottom: 40 },
  skeletonCard: {
    height: 96,
    borderRadius: radii.card,
    backgroundColor: colors.powder,
    marginBottom: spacing.md,
  },
  errorCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  errorText: { fontFamily: fonts.medium, fontSize: 14, color: colors.error, textAlign: 'center' },
  retryBtn: {
    marginTop: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radii.sm,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  retryText: { fontFamily: fonts.semiBold, fontSize: 13, color: '#ffffff' },
  todayCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
    marginBottom: spacing.md,
    shadowColor: '#14213d',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  todayTitle: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  todayRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  todayItem: { flex: 1 },
  todayLabel: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginBottom: 4 },
  todayValue: { fontFamily: fonts.bold, fontSize: 16, color: colors.text },
  chip: {
    alignSelf: 'flex-start',
    borderRadius: radii.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: { fontFamily: fonts.semiBold, fontSize: 12 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 14,
  },
  tile: {
    width: '31%',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    paddingVertical: 18,
    paddingHorizontal: 8,
    alignItems: 'center',
    shadowColor: '#14213d',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  tilePressed: { opacity: 0.85 },
  tileUnreadDot: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.peach,
  },
  tileIconCircle: {
    width: 52,
    height: 52,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  tileLabel: {
    fontFamily: fonts.semiBold,
    fontSize: 12,
    color: colors.text,
    textAlign: 'center',
  },
});
