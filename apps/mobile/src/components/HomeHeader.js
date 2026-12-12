import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, radii, spacing } from '../theme';

function getGreeting(name) {
  const hour = new Date().getHours();
  const base =
    hour >= 5 && hour < 12
      ? 'Good morning'
      : hour >= 12 && hour < 17
        ? 'Good afternoon'
        : 'Good evening';
  const firstWord = String(name || '').trim().split(/\s+/).filter(Boolean)[0];
  if (!firstWord) return base;
  const titleFirst = firstWord.charAt(0).toUpperCase() + firstWord.slice(1).toLowerCase();
  return `${base}, ${titleFirst}`;
}

export function HomeHeader({ name, code, onPressBell, hasUnread = false }) {
  const insets = useSafeAreaInsets();
  const initials = (name || 'OS')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  return (
    <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
      {/* Top Bar: Logo + Bell */}
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <View style={styles.logoBox}>
            <Ionicons name="school" size={18} color={colors.navy} />
          </View>
          <View>
            <Text style={styles.brandName}>Osqure</Text>
            <Text style={styles.brandSub}>For Education</Text>
          </View>
        </View>

        <Pressable
          onPress={onPressBell}
          style={({ pressed }) => [styles.bellBtn, pressed && styles.pressed]}
          accessibilityLabel="Open Notice Board"
        >
          <Ionicons name="notifications-outline" size={22} color="#ffffff" />
          {hasUnread && <View style={styles.unreadDot} />}
        </Pressable>
      </View>

      {/* Profile Row: Avatar + Name + ID */}
      <View style={styles.profileRow}>
        <View style={styles.avatarWrap}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.onlineDot} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.greetingText}>{getGreeting(name)}</Text>
        </View>

        <View style={styles.nameBlock}>
          <Text style={styles.userName} numberOfLines={1}>
            {name || '—'}
          </Text>
          <Text style={styles.userId}>ID: {code || '—'}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.navy,
    borderBottomLeftRadius: radii.header,
    borderBottomRightRadius: radii.header,
    paddingHorizontal: spacing.lg,
    paddingBottom: 26,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    fontFamily: fonts.bold,
    fontSize: 18,
    color: '#ffffff',
    lineHeight: 20,
  },
  brandSub: {
    fontFamily: fonts.medium,
    fontSize: 10,
    color: 'rgba(255,255,255,0.75)',
    letterSpacing: 0.5,
  },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.full,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadDot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: radii.full,
    backgroundColor: colors.peach,
  },
  pressed: { opacity: 0.75 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatarWrap: { position: 'relative' },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: radii.full,
    backgroundColor: colors.powder,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: fonts.bold,
    fontSize: 20,
    color: colors.navy,
  },
  onlineDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 14,
    height: 14,
    borderRadius: radii.full,
    backgroundColor: colors.onlineDot,
    borderWidth: 2,
    borderColor: colors.navy,
  },
  nameBlock: { flex: 1 },
  userName: {
    fontFamily: fonts.bold,
    fontSize: 20,
    color: '#ffffff',
  },
  userId: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.78)',
    marginTop: 2,
  },
});
