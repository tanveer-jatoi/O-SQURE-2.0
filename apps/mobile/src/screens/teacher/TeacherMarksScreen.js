import { useEffect, useState } from 'react';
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

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function TeacherMarksScreen({ navigation }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [totalMarks, setTotalMarks] = useState('100');
  const [date, setDate] = useState(getTodayDateString());
  const [scores, setScores] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [editItem, setEditItem] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const batchesQuery = useQuery({
    queryKey: ['teacher-batches'],
    queryFn: () => apiRequest('/teacher/batches'),
  });

  const batches = batchesQuery.data?.items || [];

  useEffect(() => {
    if (!selectedBatchId && batches.length > 0) {
      setSelectedBatchId(batches[0]._id);
    }
  }, [batches, selectedBatchId]);

  const studentsQuery = useQuery({
    queryKey: ['teacher-batch-students', selectedBatchId],
    queryFn: () => apiRequest(`/teacher/batches/${selectedBatchId}/students`),
    enabled: Boolean(selectedBatchId),
  });

  const marksQuery = useQuery({
    queryKey: ['teacher-marks', selectedBatchId],
    queryFn: () => apiRequest(`/teacher/batches/${selectedBatchId}/marks`),
    enabled: Boolean(selectedBatchId),
  });

  const students = studentsQuery.data?.items || [];
  const marks = marksQuery.data?.items || [];

  const totalNum = Number(totalMarks);

  function getScoreError(val) {
    if (val === '' || val === undefined) return '';
    const num = Number(val);
    if (Number.isNaN(num) || num < 0) return 'Cannot be negative';
    if (totalNum > 0 && num > totalNum) return `Max ${totalNum}`;
    return '';
  }

  async function handleSaveAll() {
    setFormError('');
    if (!title.trim()) {
      setFormError('Test title is required.');
      return;
    }
    if (!Number.isInteger(totalNum) || totalNum < 1) {
      setFormError('Total marks must be a whole number (at least 1).');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
      setFormError('Date must be YYYY-MM-DD.');
      return;
    }

    const entries = [];
    for (const s of students) {
      const raw = scores[s._id];
      if (raw === undefined || raw === '') continue;
      const num = Number(raw);
      if (Number.isNaN(num) || num < 0 || num > totalNum) {
        setFormError(`Invalid marks for ${s.fullName} (must be 0 to ${totalNum}).`);
        return;
      }
      entries.push({ studentId: s._id, obtainedMarks: num });
    }

    if (entries.length === 0) {
      setFormError('Enter marks for at least one student.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest(`/teacher/batches/${selectedBatchId}/marks`, {
        method: 'POST',
        body: {
          title: title.trim(),
          totalMarks: totalNum,
          date: date.trim(),
          entries,
        },
      });
      setTitle('');
      setScores({});
      setShowAddForm(false);
      queryClient.invalidateQueries({ queryKey: ['teacher-marks', selectedBatchId] });
      Alert.alert('Marks saved', 'Student marks have been saved.');
    } catch (err) {
      setFormError(err.message || 'Unable to save marks.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveEdit() {
    if (!editItem) return;
    setEditError('');
    const num = Number(editValue);
    if (editValue === '' || Number.isNaN(num) || num < 0 || num > editItem.totalMarks) {
      setEditError(`Enter a number between 0 and ${editItem.totalMarks}.`);
      return;
    }

    setSavingEdit(true);
    try {
      await apiRequest(`/teacher/marks/${editItem._id}`, {
        method: 'PATCH',
        body: { obtainedMarks: num },
      });
      setEditItem(null);
      queryClient.invalidateQueries({ queryKey: ['teacher-marks', selectedBatchId] });
    } catch (err) {
      setEditError(err.message || 'Unable to update mark.');
    } finally {
      setSavingEdit(false);
    }
  }

  const canGoBack = navigation?.canGoBack?.();

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        {canGoBack ? (
          <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Marks</Text>
          <Text style={styles.headerSubtitle}>Enter and review test marks</Text>
        </View>
        {selectedBatchId ? (
          <Pressable
            onPress={() => {
              setFormError('');
              setShowAddForm((prev) => !prev);
            }}
            style={styles.addToggleBtn}
          >
            <Ionicons name={showAddForm ? 'close' : 'add'} size={18} color="#ffffff" />
            <Text style={styles.addToggleText}>{showAddForm ? 'Close' : 'Add marks'}</Text>
          </Pressable>
        ) : null}
      </View>

      {batches.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.batchTabs}
          style={styles.batchTabsWrap}
        >
          {batches.map((b) => {
            const active = b._id === selectedBatchId;
            return (
              <Pressable
                key={b._id}
                onPress={() => {
                  setSelectedBatchId(b._id);
                  setScores({});
                }}
                style={[styles.batchChip, active && styles.batchChipActive]}
              >
                <Text style={[styles.batchChipText, active && styles.batchChipTextActive]}>
                  {b.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={marksQuery.isRefetching}
            onRefresh={() => {
              if (selectedBatchId) {
                marksQuery.refetch();
                studentsQuery.refetch();
              }
            }}
            tintColor={colors.primary}
          />
        }
      >
        {showAddForm ? (
          <View style={styles.formCard}>
            <Text style={styles.sectionTitle}>New Test Marks</Text>

            <Text style={styles.label}>Test Title</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Monthly Test"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Total Marks</Text>
                <TextInput
                  value={totalMarks}
                  onChangeText={setTotalMarks}
                  keyboardType="numeric"
                  placeholder="100"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Date (YYYY-MM-DD)</Text>
                <TextInput
                  value={date}
                  onChangeText={setDate}
                  placeholder="2026-12-06"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                />
              </View>
            </View>

            <Text style={[styles.label, { marginTop: spacing.md }]}>Students</Text>
            {students.map((s) => {
              const val = scores[s._id] ?? '';
              const errMsg = getScoreError(val);
              return (
                <View key={s._id} style={styles.studentRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.studentName}>{s.fullName}</Text>
                    <Text style={styles.rollNo}>{s.rollNo}</Text>
                    {errMsg ? <Text style={styles.inlineErr}>{errMsg}</Text> : null}
                  </View>
                  <TextInput
                    value={val}
                    onChangeText={(txt) => setScores((prev) => ({ ...prev, [s._id]: txt }))}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.scoreInput, errMsg && styles.scoreInputErr]}
                  />
                </View>
              );
            })}

            {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

            <Pressable
              onPress={handleSaveAll}
              disabled={submitting}
              style={[styles.saveBtn, submitting && { opacity: 0.7 }]}
            >
              {submitting ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.saveBtnText}>Save all</Text>
              )}
            </Pressable>
          </View>
        ) : null}

        <Text style={styles.listHeading}>Earlier Tests</Text>

        {batchesQuery.isLoading || marksQuery.isLoading ? (
          <>
            <View style={styles.skeletonCard} />
            <View style={styles.skeletonCard} />
          </>
        ) : marksQuery.isError ? (
          <View style={styles.stateCard}>
            <Text style={styles.errorText}>
              {marksQuery.error?.message || 'Unable to load marks.'}
            </Text>
            <Pressable onPress={() => marksQuery.refetch()} style={styles.retryBtn}>
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : marks.length === 0 ? (
          <View style={styles.stateCard}>
            <Ionicons name="stats-chart-outline" size={36} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No marks entered yet</Text>
            <Text style={styles.emptySubtitle}>
              Tap Add marks above to record test scores for this batch.
            </Text>
          </View>
        ) : (
          marks.map((m) => {
            const isMine =
              m.enteredBy && user?.id && m.enteredBy.toString() === user.id.toString();
            return (
              <View key={m._id} style={styles.markCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.markStudent}>
                    {m.studentId?.fullName || 'Student'}{' '}
                    <Text style={styles.markRoll}>({m.studentId?.rollNo || ''})</Text>
                  </Text>
                  <Text style={styles.markMeta}>
                    {m.title} · {m.date}
                  </Text>
                </View>
                <View style={styles.markRight}>
                  <Text style={styles.markScore}>
                    {m.obtainedMarks} / {m.totalMarks}
                  </Text>
                  {isMine ? (
                    <Pressable
                      onPress={() => {
                        setEditItem(m);
                        setEditValue(String(m.obtainedMarks));
                        setEditError('');
                      }}
                      style={styles.editBtn}
                    >
                      <Text style={styles.editBtnText}>Edit</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <Modal
        visible={Boolean(editItem)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditItem(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit Marks</Text>
            <Text style={styles.modalSub}>
              {editItem?.studentId?.fullName} · {editItem?.title} (max {editItem?.totalMarks})
            </Text>
            <TextInput
              value={editValue}
              onChangeText={setEditValue}
              keyboardType="numeric"
              style={styles.input}
            />
            {editError ? <Text style={styles.errorText}>{editError}</Text> : null}
            <View style={styles.modalActions}>
              <Pressable onPress={() => setEditItem(null)} style={styles.cancelBtn}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleSaveEdit}
                disabled={savingEdit}
                style={[styles.confirmBtn, savingEdit && { opacity: 0.7 }]}
              >
                <Text style={styles.confirmBtnText}>
                  {savingEdit ? 'Saving...' : 'Update'}
                </Text>
              </Pressable>
            </View>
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
  addToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: radii.full,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  addToggleText: { fontFamily: fonts.semiBold, fontSize: 13, color: '#ffffff' },
  batchTabsWrap: { maxHeight: 48 },
  batchTabs: { paddingHorizontal: spacing.md, gap: 8, alignItems: 'center' },
  batchChip: {
    backgroundColor: colors.surface,
    borderRadius: radii.full,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.border,
  },
  batchChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  batchChipText: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
  batchChipTextActive: { color: '#ffffff', fontFamily: fonts.semiBold },
  scroll: { padding: spacing.md, paddingBottom: 40 },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
    marginBottom: spacing.md,
    elevation: 2,
  },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.navy, marginBottom: 8 },
  label: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted, marginTop: 8, marginBottom: 4 },
  input: {
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
  },
  twoCol: { flexDirection: 'row', gap: spacing.sm },
  studentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.background,
  },
  studentName: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.text },
  rollNo: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  inlineErr: { fontFamily: fonts.medium, fontSize: 11, color: colors.error },
  scoreInput: {
    width: 72,
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 8,
    textAlign: 'center',
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.text,
  },
  scoreInputErr: { borderColor: colors.error },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: spacing.md,
  },
  saveBtnText: { fontFamily: fonts.semiBold, fontSize: 15, color: '#ffffff' },
  listHeading: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.navy,
    marginBottom: spacing.xs,
  },
  skeletonCard: {
    height: 72,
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
  errorText: { fontFamily: fonts.medium, fontSize: 13, color: colors.error, marginTop: 6 },
  retryBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.sm,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  retryText: { fontFamily: fonts.semiBold, fontSize: 13, color: '#ffffff' },
  emptyTitle: { fontFamily: fonts.semiBold, fontSize: 16, color: colors.text },
  emptySubtitle: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
  },
  markCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 1,
  },
  markStudent: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.text },
  markRoll: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  markMeta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  markRight: { alignItems: 'flex-end', gap: 4 },
  markScore: { fontFamily: fonts.bold, fontSize: 14, color: colors.text },
  editBtn: {
    backgroundColor: colors.powder,
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  editBtnText: { fontFamily: fonts.semiBold, fontSize: 12, color: colors.primary },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 33, 61, 0.45)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.lg,
  },
  modalTitle: { fontFamily: fonts.bold, fontSize: 17, color: colors.text },
  modalSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, marginVertical: 6 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: spacing.md },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 9 },
  cancelBtnText: { fontFamily: fonts.medium, fontSize: 14, color: colors.textMuted },
  confirmBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.sm,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  confirmBtnText: { fontFamily: fonts.semiBold, fontSize: 14, color: '#ffffff' },
});
