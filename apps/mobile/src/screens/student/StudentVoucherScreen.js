import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { api, getErrorMessage } from '../../api/client';
import { downloadAndSharePdf } from '../../api/pdf';
import { colors, fonts, radii, spacing } from '../../theme';

const PAYMENT_METHODS = [
  { key: 'jazzcash', label: 'JazzCash' },
  { key: 'easypaisa', label: 'Easypaisa' },
  { key: 'bank_transfer', label: 'Bank' },
  { key: 'cash', label: 'Cash' },
];

function formatRs(amount) {
  return `Rs. ${Number(amount || 0).toLocaleString('en-PK')}`;
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr).slice(0, 10);
  return d.toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' });
}

function getStatusBadge(status) {
  switch (status) {
    case 'paid':
    case 'approved':
      return { bg: colors.successBg, text: colors.success, label: status.toUpperCase() };
    case 'partial':
    case 'pending':
      return { bg: colors.peachBg, text: '#9a3412', label: status.toUpperCase() };
    case 'overdue':
    case 'rejected':
      return { bg: colors.errorBg, text: colors.error, label: status.toUpperCase() };
    default:
      return { bg: colors.powder, text: colors.primary, label: String(status || 'UNPAID').toUpperCase() };
  }
}

export function StudentVoucherScreen({ navigation }) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('vouchers');
  const [selectedVoucher, setSelectedVoucher] = useState(null);
  const [amountText, setAmountText] = useState('');
  const [method, setMethod] = useState('jazzcash');
  const [transactionId, setTransactionId] = useState('');
  const [formError, setFormError] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);

  async function handleDownloadPdf(id, apiPath, filename) {
    setDownloadingId(id);
    try {
      await downloadAndSharePdf(apiPath, filename);
    } catch (err) {
      Alert.alert('Download failed', err?.message || 'Could not download PDF.');
    } finally {
      setDownloadingId(null);
    }
  }

  const vouchersQuery = useQuery({
    queryKey: ['me-vouchers'],
    queryFn: () => api.get('/me/vouchers'),
  });

  const receiptsQuery = useQuery({
    queryKey: ['me-receipts'],
    queryFn: () => api.get('/me/receipts'),
    enabled: activeTab === 'receipts',
  });

  const payMutation = useMutation({
    mutationFn: (payload) => api.post('/me/payments', payload),
    onSuccess: () => {
      setSelectedVoucher(null);
      setFormError('');
      setTransactionId('');
      queryClient.invalidateQueries({ queryKey: ['me-vouchers'] });
      queryClient.invalidateQueries({ queryKey: ['me-home'] });
    },
    onError: (err) => {
      setFormError(err?.message || 'Could not submit payment.');
    },
  });

  const openPayModal = (voucher) => {
    const balance = Math.max(0, (voucher.total || 0) - (voucher.paidAmount || 0));
    setSelectedVoucher(voucher);
    setAmountText(String(balance));
    setMethod('jazzcash');
    setTransactionId('');
    setFormError('');
  };

  const handleSubmitPayment = () => {
    const amount = Number(amountText);
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError('Enter a valid amount.');
      return;
    }
    if (method !== 'cash' && !transactionId.trim()) {
      setFormError('Transaction ID is required for Bank / JazzCash / Easypaisa.');
      return;
    }
    setFormError('');
    payMutation.mutate({
      voucherId: selectedVoucher._id,
      amount: Math.round(amount),
      method,
      transactionId: transactionId.trim() || undefined,
    });
  };

  const currentQuery = activeTab === 'vouchers' ? vouchersQuery : receiptsQuery;
  const items = currentQuery.data?.items || [];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.screenTitle}>Vouchers & Receipts</Text>
        <View style={styles.backBtn} />
      </View>

      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'vouchers' && styles.tabBtnActive]}
          onPress={() => setActiveTab('vouchers')}
        >
          <Text style={[styles.tabText, activeTab === 'vouchers' && styles.tabTextActive]}>
            Vouchers
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'receipts' && styles.tabBtnActive]}
          onPress={() => setActiveTab('receipts')}
        >
          <Text style={[styles.tabText, activeTab === 'receipts' && styles.tabTextActive]}>
            Receipts
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={currentQuery.isRefetching}
            onRefresh={() => currentQuery.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        {currentQuery.isLoading ? (
          <View style={styles.card}>
            <View style={styles.skeletonBar} />
            <View style={[styles.skeletonBar, { width: '70%', marginTop: 12 }]} />
            <View style={[styles.skeletonBar, { width: '50%', marginTop: 12 }]} />
          </View>
        ) : currentQuery.isError ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{getErrorMessage(currentQuery.error)}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={() => currentQuery.refetch()}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              {activeTab === 'vouchers' ? 'No fee vouchers found.' : 'No payment receipts yet.'}
            </Text>
          </View>
        ) : activeTab === 'vouchers' ? (
          items.map((v) => {
            const balance = Math.max(0, (v.total || 0) - (v.paidAmount || 0));
            const badge = getStatusBadge(v.status);
            const payable = v.status !== 'paid' && v.status !== 'cancelled' && balance > 0;

            return (
              <View key={v._id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View>
                    <Text style={styles.voucherNo}>{v.voucherNo || v.month}</Text>
                    <Text style={styles.metaText}>
                      Month: {v.month} • Due: {formatDate(v.dueDate)}
                    </Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.badgeText, { color: badge.text }]}>{badge.label}</Text>
                  </View>
                </View>

                <View style={styles.amountGrid}>
                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>Total</Text>
                    <Text style={styles.amountVal}>{formatRs(v.total)}</Text>
                  </View>
                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>Paid</Text>
                    <Text style={styles.amountVal}>{formatRs(v.paidAmount)}</Text>
                  </View>
                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>Balance</Text>
                    <Text style={[styles.amountVal, { color: balance > 0 ? colors.error : colors.success }]}>
                      {formatRs(balance)}
                    </Text>
                  </View>
                </View>

                {v.payments && v.payments.length > 0 && (
                  <View style={styles.paymentsBox}>
                    <Text style={styles.paymentsTitle}>Submitted Payments</Text>
                    {v.payments.map((p) => {
                      const pBadge = getStatusBadge(p.status);
                      return (
                        <View key={p._id} style={styles.paymentRow}>
                          <Text style={styles.paymentInfo}>
                            {formatRs(p.amount)} • {p.method}
                            {p.transactionId ? ` (${p.transactionId})` : ''}
                          </Text>
                          <View style={[styles.badgeSmall, { backgroundColor: pBadge.bg }]}>
                            <Text style={[styles.badgeSmallText, { color: pBadge.text }]}>
                              {pBadge.label}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}

                <View style={styles.cardActions}>
                  {payable && (
                    <TouchableOpacity style={[styles.payBtn, { flex: 1 }]} onPress={() => openPayModal(v)}>
                      <Text style={styles.payBtnText}>Pay Now</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[styles.pdfBtn, !payable && { flex: 1 }]}
                    disabled={downloadingId === v._id}
                    onPress={() =>
                      handleDownloadPdf(
                        v._id,
                        `/me/vouchers/${v._id}/pdf`,
                        `voucher-${v.voucherNo || v.month}.pdf`
                      )
                    }
                  >
                    {downloadingId === v._id ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <>
                        <Ionicons name="download-outline" size={16} color={colors.primary} />
                        <Text style={styles.pdfBtnText}>PDF</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        ) : (
          items.map((r) => (
            <View key={r._id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View>
                  <Text style={styles.voucherNo}>{r.receiptNo}</Text>
                  <Text style={styles.metaText}>
                    Issued: {formatDate(r.issuedAt)} • Voucher: {r.voucherId?.voucherNo || r.voucherId?.month || '—'}
                  </Text>
                </View>
                <Text style={[styles.amountVal, { color: colors.success }]}>
                  {formatRs(r.amount)}
                </Text>
              </View>
              {r.paymentId ? (
                <Text style={styles.metaText}>
                  Method: {r.paymentId.method}
                  {r.paymentId.transactionId ? ` • Txn: ${r.paymentId.transactionId}` : ''}
                </Text>
              ) : null}
              <TouchableOpacity
                style={[styles.pdfBtn, { marginTop: spacing.sm }]}
                disabled={downloadingId === r._id}
                onPress={() =>
                  handleDownloadPdf(
                    r._id,
                    `/me/receipts/${r._id}/pdf`,
                    `receipt-${r.receiptNo || r._id}.pdf`
                  )
                }
              >
                {downloadingId === r._id ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <>
                    <Ionicons name="download-outline" size={16} color={colors.primary} />
                    <Text style={styles.pdfBtnText}>Download PDF</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          ))
        )}
      </ScrollView>

      <Modal
        visible={Boolean(selectedVoucher)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedVoucher(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Submit Payment</Text>
              <TouchableOpacity onPress={() => setSelectedVoucher(null)}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSub}>
              Voucher: {selectedVoucher?.voucherNo || selectedVoucher?.month}
            </Text>

            <Text style={styles.inputLabel}>Amount (PKR)</Text>
            <TextInput
              style={styles.input}
              value={amountText}
              onChangeText={setAmountText}
              keyboardType="numeric"
              placeholder="e.g. 5000"
            />

            <Text style={styles.inputLabel}>Payment Method</Text>
            <View style={styles.methodRow}>
              {PAYMENT_METHODS.map((m) => (
                <TouchableOpacity
                  key={m.key}
                  style={[styles.methodChip, method === m.key && styles.methodChipActive]}
                  onPress={() => setMethod(m.key)}
                >
                  <Text style={[styles.methodText, method === m.key && styles.methodTextActive]}>
                    {m.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {method !== 'cash' && (
              <>
                <Text style={styles.inputLabel}>Transaction ID</Text>
                <TextInput
                  style={styles.input}
                  value={transactionId}
                  onChangeText={setTransactionId}
                  placeholder="Enter bank / wallet transaction ID"
                  autoCapitalize="none"
                />
              </>
            )}

            {formError ? <Text style={styles.formError}>{formError}</Text> : null}

            <TouchableOpacity
              style={[styles.submitBtn, payMutation.isPending && { opacity: 0.7 }]}
              onPress={handleSubmitPayment}
              disabled={payMutation.isPending}
            >
              {payMutation.isPending ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <Text style={styles.submitBtnText}>Submit for Verification</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  screenTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
  tabRow: {
    flexDirection: 'row',
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.sm,
    alignItems: 'center',
  },
  tabBtnActive: { backgroundColor: colors.primary },
  tabText: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.textMuted },
  tabTextActive: { color: colors.surface },
  scrollContent: { padding: spacing.md, paddingBottom: spacing.xl, gap: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  voucherNo: { fontFamily: fonts.bold, fontSize: 16, color: colors.text },
  metaText: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radii.full },
  badgeText: { fontFamily: fonts.bold, fontSize: 11 },
  amountGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#eef2f6',
  },
  amountCol: { flex: 1 },
  amountLabel: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted },
  amountVal: { fontFamily: fonts.bold, fontSize: 14, color: colors.text, marginTop: 2 },
  paymentsBox: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#eef2f6',
    gap: 6,
  },
  paymentsTitle: { fontFamily: fonts.semiBold, fontSize: 12, color: colors.textMuted },
  paymentRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  paymentInfo: { fontFamily: fonts.regular, fontSize: 12, color: colors.text, flex: 1 },
  badgeSmall: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radii.full },
  badgeSmallText: { fontFamily: fonts.bold, fontSize: 10 },
  payBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  payBtnText: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.surface },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.lg,
    alignItems: 'center',
  },
  emptyText: { fontFamily: fonts.regular, fontSize: 14, color: colors.textMuted },
  errorCard: {
    backgroundColor: colors.errorBg,
    borderRadius: radii.md,
    padding: spacing.md,
    alignItems: 'center',
  },
  errorText: { fontFamily: fonts.medium, fontSize: 14, color: colors.error, marginBottom: spacing.sm },
  retryBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  retryText: { fontFamily: fonts.semiBold, fontSize: 13, color: colors.surface },
  skeletonBar: { height: 20, backgroundColor: '#e5e7eb', borderRadius: 6 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.card,
    borderTopRightRadius: radii.card,
    padding: spacing.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
  modalSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, marginTop: 4, marginBottom: spacing.md },
  inputLabel: { fontFamily: fonts.semiBold, fontSize: 13, color: colors.text, marginBottom: 6, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
  },
  methodRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  methodChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.full,
    backgroundColor: colors.background,
  },
  methodChipActive: { backgroundColor: colors.primary },
  methodText: { fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  methodTextActive: { color: colors.surface },
  formError: { fontFamily: fonts.medium, fontSize: 13, color: colors.error, marginTop: 10 },
  submitBtn: {
    marginTop: spacing.lg,
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitBtnText: { fontFamily: fonts.semiBold, fontSize: 15, color: colors.surface },
  cardActions: { flexDirection: 'row', gap: 10, marginTop: spacing.md },
  pdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  pdfBtnText: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.primary },
});
