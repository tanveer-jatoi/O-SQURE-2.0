import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { colors, fonts, radii, spacing } from '../../theme';

function InfoRow({ label, value }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value || '—'}</Text>
    </View>
  );
}

export function ProfileScreen() {
  const { user, logout, changePassword } = useAuth();
  const queryClient = useQueryClient();
  const isTeacher = user?.role === 'teacher';

  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const meQuery = useQuery({
    queryKey: ['me-profile'],
    queryFn: () => apiRequest('/me'),
  });

  const profile = meQuery.data?.profile;

  function openPwModal() {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPwError('');
    setPwModalOpen(true);
  }

  async function handleChangePassword() {
    setPwError('');
    if (!currentPassword) {
      setPwError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('Passwords do not match.');
      return;
    }

    setSavingPw(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPwModalOpen(false);
      Alert.alert('Password updated', 'Your password has been changed.');
    } catch (err) {
      setPwError(err.message || 'Unable to update password.');
    } finally {
      setSavingPw(false);
    }
  }

  function openEditModal() {
    setEditPhone(profile?.phone || '');
    setEditAddress(profile?.address || '');
    setEditError('');
    setEditModalOpen(true);
  }

  async function handleSaveProfile() {
    setEditError('');
    if (editPhone.trim().length < 7) {
      setEditError('Please enter a valid phone number.');
      return;
    }

    setSavingEdit(true);
    try {
      await apiRequest('/teacher/profile', {
        method: 'PATCH',
        body: {
          phone: editPhone.trim(),
          address: editAddress.trim(),
        },
      });
      setEditModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['me-profile'] });
      Alert.alert('Profile updated', 'Your contact details have been saved.');
    } catch (err) {
      setEditError(err.message || 'Unable to update profile.');
    } finally {
      setSavingEdit(false);
    }
  }

  const displayName = profile?.fullName || user?.fullName || 'User';
  const displayId = isTeacher
    ? profile?.employeeId || user?.loginId || ''
    : profile?.rollNo || user?.loginId || '';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={meQuery.isRefetching}
            onRefresh={() => meQuery.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        <View style={styles.topCard}>
          <View style={styles.avatar}>
            <Ionicons name="person-outline" size={30} color={colors.navy} />
          </View>
          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.meta}>
            {user?.role ? user.role.toUpperCase() : ''}
            {displayId ? ` · ${displayId}` : ''}
          </Text>
        </View>

        {meQuery.isLoading ? (
          <View style={styles.skeletonCard} />
        ) : meQuery.isError ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>
              {meQuery.error?.message || 'Unable to load profile.'}
            </Text>
            <Pressable onPress={() => meQuery.refetch()} style={styles.retryBtn}>
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : isTeacher ? (
          <View style={styles.infoCard}>
            <Text style={styles.sectionTitle}>Teacher Details</Text>
            <InfoRow label="Employee ID" value={profile?.employeeId} />
            <InfoRow label="Email" value={profile?.email || user?.email} />
            <InfoRow label="Phone" value={profile?.phone} />
            <InfoRow label="Address" value={profile?.address} />
          </View>
        ) : (
          <View style={styles.infoCard}>
            <Text style={styles.sectionTitle}>Student Details</Text>
            <InfoRow label="Roll Number" value={profile?.rollNo} />
            <InfoRow label="Parent Name" value={profile?.parentName} />
            <InfoRow label="Phone" value={profile?.phone} />
            <InfoRow
              label="Batch"
              value={
                profile?.batches?.length
                  ? profile.batches
                      .map((b) => (b.courseName ? `${b.name} (${b.courseName})` : b.name))
                      .join(', ')
                  : 'No active batch'
              }
            />
          </View>
        )}

        <View style={styles.actions}>
          {isTeacher ? (
            <Pressable
              onPress={openEditModal}
              style={({ pressed }) => [styles.changePwBtn, pressed && styles.pressed]}
            >
              <Ionicons name="create-outline" size={18} color={colors.primary} />
              <Text style={styles.changePwText}>Edit phone & address</Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={openPwModal}
            style={({ pressed }) => [styles.changePwBtn, pressed && styles.pressed]}
          >
            <Ionicons name="key-outline" size={18} color={colors.primary} />
            <Text style={styles.changePwText}>Change password</Text>
          </Pressable>

          <Pressable
            onPress={logout}
            style={({ pressed }) => [styles.logoutBtn, pressed && styles.pressed]}
          >
            <Ionicons name="log-out-outline" size={18} color="#ffffff" />
            <Text style={styles.logoutText}>Log out</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal
        visible={pwModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPwModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Change password</Text>
              <Pressable onPress={() => setPwModalOpen(false)}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>Current Password</Text>
            <TextInput
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry
              placeholder="Enter current password"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            <Text style={styles.inputLabel}>New Password</Text>
            <TextInput
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              placeholder="Minimum 8 characters"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Confirm New Password</Text>
            <TextInput
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              placeholder="Re-enter new password"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            {pwError ? <Text style={styles.pwError}>{pwError}</Text> : null}

            <Pressable
              onPress={handleChangePassword}
              disabled={savingPw}
              style={({ pressed }) => [
                styles.saveBtn,
                pressed && styles.pressed,
                savingPw && { opacity: 0.7 },
              ]}
            >
              {savingPw ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.saveBtnText}>Save password</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal
        visible={editModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit contact details</Text>
              <Pressable onPress={() => setEditModalOpen(false)}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>Phone</Text>
            <TextInput
              value={editPhone}
              onChangeText={setEditPhone}
              keyboardType="phone-pad"
              placeholder="Phone number"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Address</Text>
            <TextInput
              value={editAddress}
              onChangeText={setEditAddress}
              placeholder="Home address"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            {editError ? <Text style={styles.pwError}>{editError}</Text> : null}

            <Pressable
              onPress={handleSaveProfile}
              disabled={savingEdit}
              style={({ pressed }) => [
                styles.saveBtn,
                pressed && styles.pressed,
                savingEdit && { opacity: 0.7 },
              ]}
            >
              {savingEdit ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.saveBtnText}>Save changes</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.md, paddingBottom: 40 },
  topCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.lg,
    alignItems: 'center',
    marginBottom: spacing.md,
    elevation: 2,
  },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: radii.full,
    backgroundColor: colors.powder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  name: { fontFamily: fonts.bold, fontSize: 19, color: colors.text, textAlign: 'center' },
  meta: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted, marginTop: 4 },
  skeletonCard: {
    height: 180,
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
  infoCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
    marginBottom: spacing.md,
    elevation: 2,
  },
  sectionTitle: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.navy,
    marginBottom: spacing.sm,
  },
  row: {
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.background,
  },
  rowLabel: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  rowValue: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.text, marginTop: 2 },
  actions: { gap: spacing.sm },
  changePwBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 14,
  },
  changePwText: { fontFamily: fonts.semiBold, fontSize: 15, color: colors.primary },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.error,
    borderRadius: radii.md,
    paddingVertical: 14,
  },
  pressed: { opacity: 0.8 },
  logoutText: { fontFamily: fonts.semiBold, fontSize: 15, color: '#ffffff' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 33, 61, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.card,
    borderTopRightRadius: radii.card,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  modalTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
  inputLabel: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.text,
    marginBottom: 4,
    marginTop: spacing.sm,
  },
  input: {
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
  },
  pwError: { fontFamily: fonts.medium, fontSize: 13, color: colors.error, marginTop: spacing.sm },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: spacing.md,
  },
  saveBtnText: { fontFamily: fonts.semiBold, fontSize: 15, color: '#ffffff' },
});
