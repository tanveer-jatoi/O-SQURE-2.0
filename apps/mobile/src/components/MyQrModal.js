import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { colors, fonts, radii, spacing } from '../theme';

export function MyQrModal({ visible, onClose, code, name }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>My QR</Text>
          <Text style={styles.name}>{name || '—'}</Text>
          <Text style={styles.code}>ID: {code || '—'}</Text>

          <View style={styles.qrBox}>
            {code ? (
              <QRCode value={String(code)} size={200} color={colors.text} backgroundColor="#ffffff" />
            ) : (
              <Text style={styles.noCode}>ID unavailable</Text>
            )}
          </View>

          <Text style={styles.hint}>Show this QR to the scanner at reception</Text>

          <Pressable onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(20, 33, 61, 0.45)',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: spacing.lg,
    paddingTop: 12,
    paddingBottom: spacing.xl,
    alignItems: 'center',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: radii.full,
    backgroundColor: colors.border,
    marginBottom: spacing.md,
  },
  title: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
  name: { fontFamily: fonts.semiBold, fontSize: 16, color: colors.text, marginTop: 6 },
  code: { fontFamily: fonts.medium, fontSize: 13, color: colors.primary, marginTop: 2 },
  qrBox: {
    marginVertical: spacing.lg,
    padding: spacing.md,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: colors.border,
  },
  noCode: { fontFamily: fonts.regular, fontSize: 14, color: colors.textMuted },
  hint: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  closeBtn: {
    width: '100%',
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 13,
    alignItems: 'center',
  },
  closeText: { fontFamily: fonts.semiBold, fontSize: 15, color: '#ffffff' },
});
