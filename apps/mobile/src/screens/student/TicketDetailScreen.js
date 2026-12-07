import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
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
import { colors, fonts, radii, spacing } from '../../theme';

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function TicketDetailScreen({ navigation, route }) {
  const { ticketId, title = 'Ticket' } = route.params || {};
  const queryClient = useQueryClient();

  const [replyText, setReplyText] = useState('');
  const [replyError, setReplyError] = useState('');
  const [sending, setSending] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['me-ticket', ticketId],
    queryFn: () => apiRequest(`/me/tickets/${ticketId}`),
    enabled: Boolean(ticketId),
  });

  const ticket = detailQuery.data?.ticket;

  useEffect(() => {
    if (ticket) {
      queryClient.invalidateQueries({ queryKey: ['me-tickets'] });
    }
  }, [ticket, queryClient]);

  async function handleSendReply() {
    setReplyError('');
    if (!replyText.trim()) return;
    setSending(true);
    try {
      await apiRequest(`/me/tickets/${ticketId}/replies`, {
        method: 'POST',
        body: { message: replyText.trim() },
      });
      setReplyText('');
      queryClient.invalidateQueries({ queryKey: ['me-ticket', ticketId] });
      queryClient.invalidateQueries({ queryKey: ['me-tickets'] });
    } catch (err) {
      setReplyError(err.message || 'Unable to send reply.');
    } finally {
      setSending(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {ticket?.subject || title}
          </Text>
          <Text style={styles.headerSubtitle}>
            {ticket ? `${ticket.status.replace('_', ' ')} · ${formatDate(ticket.createdAt)}` : ''}
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={
            <RefreshControl
              refreshing={detailQuery.isRefetching}
              onRefresh={() => detailQuery.refetch()}
              tintColor={colors.primary}
            />
          }
        >
          {detailQuery.isLoading ? (
            <View style={styles.skeletonCard} />
          ) : detailQuery.isError || !ticket ? (
            <View style={styles.stateCard}>
              <Text style={styles.errorText}>
                {detailQuery.error?.message || 'Unable to load ticket.'}
              </Text>
              <Pressable onPress={() => detailQuery.refetch()} style={styles.retryBtn}>
                <Text style={styles.retryText}>Retry</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={styles.studentBubble}>
                <Text style={styles.bubbleRole}>You · {formatDate(ticket.createdAt)}</Text>
                <Text style={styles.bubbleText}>{ticket.message}</Text>
              </View>

              {(ticket.replies || []).map((rep) => {
                const isAdmin = rep.role === 'admin';
                return (
                  <View
                    key={rep._id}
                    style={isAdmin ? styles.adminBubble : styles.studentBubble}
                  >
                    <Text style={styles.bubbleRole}>
                      {isAdmin ? 'School Office' : 'You'} · {formatDate(rep.at)}
                    </Text>
                    <Text style={styles.bubbleText}>{rep.message}</Text>
                  </View>
                );
              })}
            </>
          )}
        </ScrollView>

        {ticket && ticket.status !== 'closed' ? (
          <View style={styles.replyBar}>
            {replyError ? <Text style={styles.replyError}>{replyError}</Text> : null}
            <View style={styles.replyRow}>
              <TextInput
                value={replyText}
                onChangeText={setReplyText}
                placeholder="Write a reply..."
                placeholderTextColor={colors.textMuted}
                maxLength={1000}
                style={styles.replyInput}
              />
              <Pressable
                onPress={handleSendReply}
                disabled={sending || !replyText.trim()}
                style={[styles.sendBtn, (sending || !replyText.trim()) && { opacity: 0.6 }]}
              >
                {sending ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Ionicons name="send" size={18} color="#ffffff" />
                )}
              </Pressable>
            </View>
          </View>
        ) : ticket?.status === 'closed' ? (
          <View style={styles.closedBar}>
            <Text style={styles.closedText}>This ticket is closed.</Text>
          </View>
        ) : null}
      </KeyboardAvoidingView>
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
  headerTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
  headerSubtitle: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
    textTransform: 'capitalize',
  },
  scroll: { padding: spacing.md, paddingBottom: 24, gap: 10 },
  skeletonCard: { height: 120, borderRadius: radii.card, backgroundColor: colors.powder },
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
  studentBubble: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
    marginLeft: 20,
    elevation: 1,
  },
  adminBubble: {
    backgroundColor: colors.powder,
    borderRadius: radii.card,
    padding: spacing.md,
    marginRight: 20,
  },
  bubbleRole: { fontFamily: fonts.medium, fontSize: 11, color: colors.textMuted, marginBottom: 4 },
  bubbleText: { fontFamily: fonts.regular, fontSize: 14, color: colors.text, lineHeight: 20 },
  replyBar: {
    backgroundColor: colors.surface,
    padding: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  replyError: { fontFamily: fonts.medium, fontSize: 12, color: colors.error, marginBottom: 4 },
  replyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  replyInput: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radii.full,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closedBar: {
    backgroundColor: colors.surface,
    padding: spacing.md,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  closedText: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
});
