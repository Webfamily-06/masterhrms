import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi, type HybridMailSenderOption } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

interface MobileMailSenderSelectProps {
  module?: string;
  value: string;
  onChange: (senderId: string) => void;
  disabled?: boolean;
  label?: string;
  allowSetDefault?: boolean;
}

export function MobileMailSenderSelect({
  module = 'general',
  value,
  onChange,
  disabled = false,
  label = 'From Email',
  allowSetDefault = true,
}: MobileMailSenderSelectProps) {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(false);

  const sendersQuery = useQuery({
    queryKey: ['mail-senders', module],
    queryFn: () => hrmsApi.getMailSenders(module),
    staleTime: 30_000,
    retry: 1,
  });

  const senders: HybridMailSenderOption[] = sendersQuery.data?.senders ?? [];
  const defaultSenderId = sendersQuery.data?.defaultSenderId || 'platform';

  useEffect(() => {
    if (!senders.length) return;
    const current = senders.find((s) => s.id === value && s.selectable);
    if (current) return;
    const preferred = senders.find((s) => s.id === defaultSenderId && s.selectable);
    const fallback = senders.find((s) => s.selectable);
    const next = preferred?.id || fallback?.id || 'platform';
    if (next && next !== value) {
      onChange(next);
    }
  }, [defaultSenderId, onChange, senders, value]);

  const setDefaultMut = useMutation({
    mutationFn: (senderId: string) =>
      hrmsApi.updateMailPreferences({
        moduleSenders: { [module]: senderId },
      }),
    onSuccess: async () => {
      void notifySuccess();
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['mail-senders'] }),
        qc.invalidateQueries({ queryKey: ['mail-preferences'] }),
      ]);
    },
    onError: () => void notifyError(),
  });

  const activeSender =
    senders.find((s) => s.id === value) ||
    senders.find((s) => s.id === defaultSenderId) ||
    null;

  const isDefault = Boolean(activeSender && activeSender.id === defaultSenderId);

  return (
    <View style={styles.wrap}>
      <View style={styles.labelRow}>
        <View style={styles.labelLeft}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>
            {label}
          </AppText>
          {activeSender?.isPlatformDefault ? (
            <AppBadge label="Default Mail" tone="info" />
          ) : null}
        </View>
        {allowSetDefault && activeSender?.selectable ? (
          <Pressable
            accessibilityRole="button"
            disabled={disabled || setDefaultMut.isPending || isDefault}
            onPress={() => setDefaultMut.mutate(activeSender.id)}
            style={styles.defaultBtn}
          >
            <AppText
              variant="captionSemiBold"
              color={isDefault ? theme.success : theme.brandPrimary}
            >
              {setDefaultMut.isPending
                ? 'Saving...'
                : isDefault
                  ? 'Module Default'
                  : 'Set as Default'}
            </AppText>
          </Pressable>
        ) : null}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Select sender email (${activeSender?.email || 'MasterHRMS Default Mail'})`}
        disabled={disabled || sendersQuery.isLoading}
        onPress={() => setExpanded((prev) => !prev)}
        style={[
          styles.trigger,
          {
            backgroundColor: theme.bgCanvas,
            borderColor: expanded ? theme.brandPrimary : theme.border,
          },
        ]}
      >
        <View style={styles.triggerTextWrap}>
          <AppText variant="bodySemiBold" style={styles.body16} numberOfLines={1}>
            {activeSender
              ? `${activeSender.label || activeSender.name} (${activeSender.email || 'Platform Mail'})`
              : sendersQuery.isLoading
                ? 'Loading senders...'
                : 'MasterHRMS Default Mail'}
          </AppText>
          <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
            {activeSender
              ? `${activeSender.isPlatformDefault ? 'Built-in Relay' : activeSender.provider}${
                  activeSender.notice ? ` · ${activeSender.notice}` : ''
                }`
              : 'Send immediately with zero mailbox setup'}
          </AppText>
        </View>
        <AppSymbol
          name={expanded ? 'chevron.up' : 'chevron.down'}
          size={16}
          color={theme.textMuted}
          weight="semibold"
        />
      </Pressable>

      {expanded && senders.length > 0 ? (
        <View
          style={[
            styles.dropdown,
            { backgroundColor: theme.bgSurface, borderColor: theme.border },
          ]}
        >
          <ScrollView nestedScrollEnabled style={styles.dropdownScroll}>
            {senders.map((s, idx) => {
              const selected = s.id === (activeSender?.id || value);
              return (
                <Pressable
                  key={s.id}
                  accessibilityRole="button"
                  disabled={!s.selectable}
                  onPress={() => {
                    onChange(s.id);
                    setExpanded(false);
                  }}
                  style={[
                    styles.optionRow,
                    {
                      backgroundColor: selected ? theme.bgBrandSoft : 'transparent',
                      borderBottomColor: idx < senders.length - 1 ? theme.border : 'transparent',
                      borderBottomWidth: idx < senders.length - 1 ? StyleSheet.hairlineWidth : 0,
                      opacity: s.selectable ? 1 : 0.5,
                    },
                  ]}
                >
                  <View style={styles.optionTextWrap}>
                    <AppText variant="bodySemiBold" style={styles.body16} numberOfLines={1}>
                      {s.label || s.name}
                    </AppText>
                    <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                      {s.email || s.provider} · {s.isPlatformDefault ? 'Default Mail' : s.provider}
                      {!s.selectable ? ` · Unavailable (${s.status})` : ''}
                    </AppText>
                  </View>
                  {selected ? (
                    <AppSymbol name="checkmark" size={16} color={theme.brandPrimary} weight="semibold" />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  labelLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  defaultBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  trigger: {
    minHeight: 52,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  triggerTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  body16: { fontSize: 16 },
  dropdown: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  dropdownScroll: {
    maxHeight: 240,
  },
  optionRow: {
    minHeight: 50,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  optionTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
});
