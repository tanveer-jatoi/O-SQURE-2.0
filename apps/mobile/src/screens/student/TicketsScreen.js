import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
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
import { SCHOOL_INFO } from '../../config/school';
import { colors, fonts, radii, spacing } from '../../theme';

const STATUS_BADGES = {
  open: { label: 'Open', bg: colors.powder, text: colors.primary },
  in_progress: { label: 'In Progress', bg: colors.peachBg, text: colors.peach },
  resolved: { label: 'Resolved', bg: colors.successBg, text: colors.success },
  closed: { label: 'Closed', bg: colors.lavender, text: colors.textMuted },
};

const REQUEST_CATEGORIES = ['general', 'certificate', 'card', 'schedule', 'other'];

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function TicketsScreen({ navigation, route }) {
  const { type = 'support', title = 'Support' } = route.params || {};
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState('general');
  const [rating, setRating] = useState(5);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const ticketsQuery = useQuery({
    queryKey: ['me-tickets', type],
    queryFn: () => apiRequest(`/me/tickets?type=${type}`),
  });

  const items = ticketsQuery.data?.items || [];

  function openNewModal() {
    setSubject('');
    setMessage('');
    setCategory('general');
    setRating(5);
    setFormError('');
    setModalOpen(true);
  }

  async function handleCreate() {
    setFormError('');
    if (!subject.trim()) {
      setFormError('Subject is required.');
      return;
    }
    if (!message.trim()) {
      setFormError('Message is required.');
      return;
    }

    setSubmitting(true);
    try {
      const body = {
        type,
        subject: subject.trim(),
        message: message.trim(),
        ...(type === 'request' ? { category } : {}),
        ...(type === 'feedback' ? { rating } : {}),
      };
      await apiRequest('/me/tickets', { method: 'POST', body });
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['me-tickets'] });
      Alert.alert('Submitted', 'Your ticket has been sent to the office.');
    } catch (err) {
      setFormError(err.message || 'Unable to submit ticket.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>{title}</Text>
          <Text style={styles.headerSubtitle}>Your {title.toLowerCase()} tickets</Text>
        </View>
        <Pressable onPress={openNewModal} style={styles.newBtn}>
          <Ionicons name="add" size={18} color="#ffffff" />
          <Text style={styles.newBtnText}>New</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={ticketsQuery.isRefetching}
            onRefresh={() => ticketsQuery.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        {type === 'support' ? (
          <View style={styles.contactCard}>
            <Text style={styles.contactTitle}>{SCHOOL_INFO.name}</Text>
            <Text style={styles.contactMeta}>{SCHOOL_INFO.address}</Text>
            <Text style={styles.contactMeta}>{SCHOOL_INFO.officeHours}</Text>
            <View style={styles.contactActions}>
              <Pressable
                onPress={() => Linking.openURL(`tel:${SCHOOL_INFO.phone.replace(/\s+/g, '')}`)}
                style={styles.contactBtn}
              >
                <Ionicons name="call-outline" size={16} color={colors.primary} />
                <Text style={styles.contactBtnText}>Call</Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  Linking.openURL(`https://wa.me/${SCHOOL_INFO.whatsapp.replace(/[^\d]/g, '')}`)
                }
                style={styles.contactBtn}
              >
                <Ionicons name="logo-whatsapp" size={16} color={colors.success} />
                <Text style={[styles.contactBtnText, { color: colors.success }]}>WhatsApp</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {ticketsQuery.isLoading ? (
          <>
            <View style={styles.skeletonCard} />
            <View style={styles.skeletonCard} />
          </>
        ) : ticketsQuery.isError ? (
          <View style={styles.stateCard}>
            <Ionicons name="alert-circle-outline" size={32} color={colors.error} />
            <Text style={styles.errorText}>
              {ticketsQuery.error?.message || 'Unable to load tickets.'}
            </Text>
            <Pressable onPress={() => ticketsQuery.refetch()} style={styles.retryBtn}>
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.stateCard}>
            <Ionicons name="chatbox-ellipses-outline" size={36} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No {title.toLowerCase()} yet</Text>
            <Text style={styles.emptySubtitle}>
              Tap + New above to send a {title.toLowerCase()} to the school office.
            </Text>
          </View>
        ) : (
          items.map((item) => {
            const badge = STATUS_BADGES[item.status] || STATUS_BADGES.open;
            return (
              <Pressable
                key={item._id}
                onPress={() => navigation.navigate('TicketDetail', { ticketId: item._id, title })}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              >
                <View style={styles.cardTop}>
                  <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.badgeText, { color: badge.text }]}>{badge.label}</Text>
                  </View>
                  <View style={styles.cardTopRight}>
                    {item.studentUnread ? <View style={styles.unreadDot} /> : null}
                    <Text style={styles.dateText}>{formatDate(item.createdAt)}</Text>
                  </View>
                </View>
                <Text style={styles.subject} numberOfLines={1}>
                  {item.subject}
                </Text>
                <Text style={styles.preview} numberOfLines={2}>
                  {item.message}
                </Text>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>New {title}</Text>
              <Pressable onPress={() => setModalOpen(false)}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>

            <Text style={styles.label}>Subject</Text>
            <TextInput
              value={subject}
              onChangeText={setSubject}
              maxLength={100}
              placeholder="Short summary"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            {type === 'request' ? (
              <>
                <Text style={styles.label}>Category</Text>
                <View style={styles.chipRow}>
                  {REQUEST_CATEGORIES.map((cat) => (
                    <Pressable
                      key={cat}
                      onPress={() => setCategory(cat)}
                      style={[styles.catChip, category === cat && styles.catChipActive]}
                    >
                      <Text
                        style={[styles.catChipText, category === cat && styles.catChipTextActive]}
                      >
                        {cat}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            {type === 'feedback' ? (
              <>
                <Text style={styles.label}>Rating (1 to 5)</Text>
                <View style={styles.starRow}>
                  {[1, 2, 3, 4, 5].map((num) => (
                    <Pressable key={num} onPress={() => setRating(num)} style={styles.starBtn}>
                      <Ionicons
                        name={num <= rating ? 'star' : 'star-outline'}
                        size={26}
                        color={num <= rating ? colors.peach : colors.textMuted}
                      />
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            <Text style={styles.label}>Message</Text>
            <TextInput
              value={message}
              onChangeText={setMessage}
              maxLength={1000}
              multiline
              numberOfLines={4}
              placeholder="Write your details here..."
              placeholderTextColor={colors.textMuted}
              style={[styles.input, styles.textArea]}
            />

            {formError ? <Text style={styles.formError}>{formError}</Text> : null}

            <Pressable
              onPress={handleCreate}
              disabled={submitting}
              style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
            >
              {submitting ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.submitBtnText}>Submit</Text>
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
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: radii.full,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  newBtnText: { fontFamily: fonts.semiBold, fontSize: 13, color: '#ffffff' },
  scroll: { padding: spacing.md, paddingBottom: 40 },
  contactCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
    marginBottom: spacing.md,
    elevation: 2,
  },
  contactTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy },
  contactMeta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  contactActions: { flexDirection: 'row', gap: 10, marginTop: spacing.sm },
  contactBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.background,
    borderRadius: radii.full,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  contactBtnText: { fontFamily: fonts.semiBold, fontSize: 13, color: colors.primary },
  skeletonCard: {
    height: 96,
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
  pressed: { opacity: 0.85 },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  badge: { borderRadius: radii.full, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontFamily: fonts.semiBold, fontSize: 11 },
  cardTopRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.peach },
  dateText: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  subject: { fontFamily: fonts.bold, fontSize: 15, color: colors.text },
  preview: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, marginTop: 3 },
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
    marginBottom: spacing.sm,
  },
  modalTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
  label: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.text,
    marginTop: spacing.sm,
    marginBottom: 4,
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
  textArea: { minHeight: 92, textAlignVertical: 'top' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: {
    backgroundColor: colors.background,
    borderRadius: radii.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  catChipActive: { backgroundColor: colors.primary },
  catChipText: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted, textTransform: 'capitalize' },
  catChipTextActive: { color: '#ffffff' },
  starRow: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  starBtn: { padding: 2 },
  formError: { fontFamily: fonts.medium, fontSize: 13, color: colors.error, marginTop: spacing.sm },
  submitBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: spacing.md,
  },
  submitBtnText: { fontFamily: fonts.semiBold, fontSize: 15, color: '#ffffff' },
});
