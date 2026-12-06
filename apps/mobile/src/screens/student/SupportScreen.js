import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { SCHOOL_INFO } from '../../config/school';
import { colors, fonts, radii, spacing } from '../../theme';

function ContactRow({ icon, tintBg, tintColor, label, value, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.card, pressed && onPress && styles.pressed]}
    >
      <View style={[styles.iconCircle, { backgroundColor: tintBg }]}>
        <Ionicons name={icon} size={22} color={tintColor} />
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.cardLabel}>{label}</Text>
        <Text style={styles.cardValue}>{value}</Text>
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

export function SupportScreen({ navigation }) {
  function openPhone() {
    const clean = SCHOOL_INFO.phone.replace(/\s+/g, '');
    Linking.openURL(`tel:${clean}`);
  }

  function openWhatsApp() {
    const digits = SCHOOL_INFO.whatsapp.replace(/[^\d]/g, '');
    Linking.openURL(`https://wa.me/${digits}`);
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View>
          <Text style={styles.headerTitle}>Support</Text>
          <Text style={styles.headerSubtitle}>{SCHOOL_INFO.name}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <ContactRow
          icon="call-outline"
          tintBg={colors.powder}
          tintColor={colors.primary}
          label="Phone"
          value={SCHOOL_INFO.phone}
          onPress={openPhone}
        />
        <ContactRow
          icon="logo-whatsapp"
          tintBg={colors.successBg}
          tintColor={colors.success}
          label="WhatsApp"
          value={SCHOOL_INFO.whatsapp}
          onPress={openWhatsApp}
        />
        <ContactRow
          icon="location-outline"
          tintBg={colors.lavender}
          tintColor={colors.navy}
          label="Address"
          value={SCHOOL_INFO.address}
        />
        <ContactRow
          icon="time-outline"
          tintBg={colors.peachBg}
          tintColor={colors.peach}
          label="Office Hours"
          value={SCHOOL_INFO.officeHours}
        />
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    elevation: 2,
  },
  pressed: { opacity: 0.8 },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1 },
  cardLabel: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  cardValue: { fontFamily: fonts.semiBold, fontSize: 15, color: colors.text, marginTop: 2 },
});
