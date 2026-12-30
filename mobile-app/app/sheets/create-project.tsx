import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AiProjectPlannerFlow } from '@/components/copilot/risk-triage-and-planner';
import { AppInput } from '@/components/ui/app-input';
import { AppText } from '@/components/ui/app-text';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { MorphActionButton, type MorphButtonState } from '@/components/ui/motion-primitives';
import { DatePickerField } from '@/components/ui/picker-fields';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

const PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;
const HEALTH_OPTIONS = [
  { key: 'on_track', label: 'On Track' },
  { key: 'at_risk', label: 'At Risk' },
  { key: 'off_track', label: 'Off Track' },
] as const;

export default function CreateOrEditProjectSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { projectId, mode } = useLocalSearchParams<{ projectId?: string; mode?: string }>();
  const isEdit = Boolean(projectId);
  const [createMode, setCreateMode] = useState<'manual' | 'ai'>(() =>
    !projectId && mode === 'ai' ? 'ai' : 'manual'
  );

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [clientName, setClientName] = useState('');
  const [budget, setBudget] = useState('');
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]>('medium');
  const [healthStatus, setHealthStatus] = useState<'on_track' | 'at_risk' | 'off_track'>('on_track');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [btnState, setBtnState] = useState<MorphButtonState>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const existingQuery = useQuery({
    queryKey: ['mobile-project-detail', projectId],
    queryFn: () => hrmsApi.getMobileProjectDetail(String(projectId)),
    enabled: isEdit,
  });

  useEffect(() => {
    const p = existingQuery.data?.project;
    if (!p) return;
    setName(p.name || '');
    setDescription(p.description || '');
    setClientName(p.clientName || '');
    setBudget(p.budget ? String(p.budget) : '');
    if (p.priority && PRIORITIES.includes(p.priority as (typeof PRIORITIES)[number])) {
      setPriority(p.priority as (typeof PRIORITIES)[number]);
    }
    if (p.healthStatus === 'at_risk' || p.healthStatus === 'off_track') {
      setHealthStatus(p.healthStatus);
    } else {
      setHealthStatus('on_track');
    }
    if (p.startDate) setStartDate(String(p.startDate).slice(0, 10));
    if (p.dueDate) setDueDate(String(p.dueDate).slice(0, 10));
  }, [existingQuery.data?.project]);

  const handleSave = async () => {
    setErrorMsg(null);
    if (!name.trim()) {
      setErrorMsg('Project name is required.');
      void notifyError();
      return;
    }
    try {
      setBtnState('loading');
      if (isEdit && projectId) {
        await hrmsApi.updateMobileProjectMeta(String(projectId), {
          name: name.trim(),
          description: description.trim(),
          clientName: clientName.trim() || undefined,
          budget: Number(budget || 0) || 0,
          priority,
          healthStatus,
          startDate: startDate || undefined,
          dueDate: dueDate || undefined,
        });
      } else {
        await hrmsApi.createMobileProject({
          name: name.trim(),
          description: description.trim() || undefined,
          clientName: clientName.trim() || undefined,
          budget: Number(budget || 0) || 0,
          priority,
          healthStatus,
          startDate: startDate || undefined,
          dueDate: dueDate || undefined,
        });
      }
      setBtnState('success');
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['mobile-projects'] }),
        ...(projectId
          ? [queryClient.invalidateQueries({ queryKey: ['mobile-project-detail', projectId] })]
          : []),
      ]);
      setTimeout(() => router.back(), 250);
    } catch (err) {
      setBtnState('error');
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save project.');
    }
  };

  return (
    <BottomSheetFrame
      title={isEdit ? 'Edit Project' : 'New Project'}
      variant="sheet"
      onClose={() => router.back()}
      disableBackdropDismiss={btnState === 'loading'}
      rightAction={
        createMode === 'ai' && !isEdit
          ? undefined
          : {
              icon: 'checkmark',
              accessibilityLabel: isEdit ? 'Save Project' : 'Create Project',
              disabled: btnState === 'loading' || !name.trim(),
              onPress: () => void handleSave(),
            }
      }
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        extraScrollHeight={104}
      >
        {!isEdit ? (
          <SegmentedControl<'manual' | 'ai'>
            value={createMode}
            onChange={setCreateMode}
            options={[
              { key: 'manual', label: 'Manual Setup' },
              { key: 'ai', label: 'AI 4-Week Planner' },
            ]}
          />
        ) : null}

        {!isEdit && createMode === 'ai' ? (
          <AiProjectPlannerFlow
            onCreated={async () => {
              await queryClient.invalidateQueries({ queryKey: ['mobile-projects'] });
              router.back();
            }}
          />
        ) : (
          <>
        <GroupedSection title="Project Profile" disableViewToggle>
          <GroupedRow>
            <AppInput
              testID="project-name-input"
              label="Project Name"
              required
              value={name}
              onChangeText={setName}
              placeholder="e.g. FY27 HRMS Core Rollout"
              autoComplete="off"
              textContentType="none"
              autoCapitalize="words"
              returnKeyType="next"
              error={errorMsg && !name.trim() ? 'Project name is required.' : null}
            />
          </GroupedRow>
          <GroupedRow>
            <AppInput
              label="Description"
              variant="multiline"
              value={description}
              onChangeText={setDescription}
              placeholder="Scope, key deliverables, stakeholders..."
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
            />
          </GroupedRow>
          <GroupedRow>
            <View style={styles.rowTwo}>
              <View style={styles.flex}>
                <AppInput
                  label="Client / Sponsor"
                  value={clientName}
                  onChangeText={setClientName}
                  placeholder="Optional"
                  autoComplete="organization"
                  textContentType="organizationName"
                  autoCapitalize="words"
                  returnKeyType="next"
                />
              </View>
              <View style={styles.flex}>
                <AppInput
                  label="Budget (INR)"
                  variant="currency"
                  value={budget}
                  onChangeText={setBudget}
                  placeholder="250000"
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="numeric"
                  returnKeyType="done"
                />
              </View>
            </View>
          </GroupedRow>
          <GroupedRow>
            <View style={styles.rowTwo}>
              <DatePickerField label="Start Date" value={startDate} onChange={setStartDate} style={styles.flex} />
              <DatePickerField label="Target Due Date" value={dueDate} onChange={setDueDate} style={styles.flex} />
            </View>
          </GroupedRow>
          <GroupedRow>
            <AppText variant="captionSemiBold">Priority</AppText>
            <View style={styles.chipRow}>
              {PRIORITIES.map((p) => {
                const active = priority === p;
                return (
                  <Pressable
                    key={p}
                    onPress={() => {
                      impactLight();
                      setPriority(p);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                      {p.toUpperCase()}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </GroupedRow>
          <GroupedRow isLast>
            <AppText variant="captionSemiBold">Health Status</AppText>
            <View style={styles.chipRow}>
              {HEALTH_OPTIONS.map((h) => {
                const active = healthStatus === h.key;
                return (
                  <Pressable
                    key={h.key}
                    onPress={() => {
                      impactLight();
                      setHealthStatus(h.key);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.accentInfo : theme.bgCanvas,
                        borderColor: active ? theme.accentInfo : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                      {h.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </GroupedRow>
        </GroupedSection>

        {errorMsg ? (
          <AppText variant="captionSemiBold" color={theme.danger}>
            {errorMsg}
          </AppText>
        ) : null}

        <MorphActionButton
          testID="submit-project-btn"
          state={btnState}
          idleLabel={isEdit ? 'Save Changes' : 'Create Project'}
          loadingLabel="Saving..."
          successLabel="Saved"
          errorLabel="Retry"
          disabled={!name.trim()}
          onPress={() => void handleSave()}
        />
          </>
        )}
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 32 },
  rowTwo: { flexDirection: 'row', gap: 10 },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  textArea: {
    minHeight: 76,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
