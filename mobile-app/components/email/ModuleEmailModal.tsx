import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { MobileMailSenderSelect } from './MobileMailSenderSelect';

export interface ModuleEmailModalProps {
  visible: boolean;
  onClose: () => void;
  module: string;
  title: string;
  description?: string;
  defaultTo?: string;
  lockRecipient?: boolean;
  defaultSubject?: string;
  defaultBody?: string;
  sourceResourceId?: string;
  endpoint?: string;
  extraPayload?: Record<string, unknown>;
  onSent?: (res: Record<string, unknown>) => void;
}

export function ModuleEmailModal({
  visible,
  onClose,
  module,
  title,
  description,
  defaultTo = '',
  lockRecipient = false,
  defaultSubject = '',
  defaultBody = '',
  sourceResourceId,
  endpoint,
  extraPayload,
  onSent,
}: ModuleEmailModalProps) {
  const theme = useAppTheme();
  const [senderId, setSenderId] = useState('platform');
  const [toEmail, setToEmail] = useState(defaultTo);
  const [ccEmail, setCcEmail] = useState('');
  const [subject, setSubject] = useState(defaultSubject);
  const [body, setBody] = useState(defaultBody);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setToEmail(defaultTo);
      setCcEmail('');
      setSubject(defaultSubject);
      setBody(defaultBody);
      setErrMsg(null);
    }
  }, [visible, defaultTo, defaultSubject, defaultBody]);

  const sendMut = useMutation({
    mutationFn: async () => {
      const cleanTo = toEmail.trim();
      const firstAddr = cleanTo.split(/[;,]/)[0]?.trim() || '';
      if (!firstAddr || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(firstAddr)) {
        throw new Error('Enter a valid recipient email address.');
      }
      if (!subject.trim()) {
        throw new Error('Enter an email subject.');
      }

      if (endpoint) {
        return hrmsApi.sendModuleEndpointEmail(endpoint, {
          email: cleanTo,
          to: cleanTo,
          cc: ccEmail.trim() || undefined,
          subject: subject.trim(),
          message: body.trim() || undefined,
          text: body.trim() || undefined,
          requestedSenderId: senderId || 'platform',
          senderId: senderId || 'platform',
          sourceModule: module,
          sourceResourceId,
          ...(extraPayload || {}),
        });
      }

      return hrmsApi.sendHybridMail({
        sourceModule: module,
        sourceResourceId,
        requestedSenderId: senderId || 'platform',
        to: cleanTo
          .split(/[;,]/)
          .map((s) => s.trim())
          .filter(Boolean),
        cc: ccEmail.trim()
          ? ccEmail
              .split(/[;,]/)
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
        subject: subject.trim(),
        text: body.trim() || ' ',
        idempotencyKey: `${module}-${sourceResourceId || 'msg'}-${Date.now()}`,
        ...(extraPayload || {}),
      });
    },
    onSuccess: (res) => {
      if (res?.success === false || res?.bounced) {
        void notifyError();
        setErrMsg(String(res?.error || res?.message || 'Email delivery failed.'));
        return;
      }
      void notifySuccess();
      onSent?.(res);
      onClose();
    },
    onError: (err: unknown) => {
      void notifyError();
      setErrMsg(err instanceof Error ? err.message : 'Unable to send email.');
    },
  });

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.bgCanvas }]} edges={['top', 'bottom']}>
        <View style={[styles.header, { borderBottomColor: theme.border, backgroundColor: theme.bgSurface }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close email dialog"
            onPress={onClose}
            style={styles.closeBtn}
          >
            <AppSymbol name="xmark" size={18} color={theme.textPrimary} weight="semibold" />
          </Pressable>
          <View style={styles.headerTextWrap}>
            <AppText variant="cardTitle" numberOfLines={1}>
              {title}
            </AppText>
            {description ? (
              <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
                {description}
              </AppText>
            ) : null}
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <MobileMailSenderSelect
            module={module}
            value={senderId}
            onChange={setSenderId}
            disabled={sendMut.isPending}
          />

          <View style={styles.fieldBlock}>
            <View style={styles.labelRow}>
              <AppText variant="captionSemiBold">To</AppText>
              {lockRecipient ? <AppBadge label="Locked Recipient" tone="neutral" /> : null}
            </View>
            <TextInput
              value={toEmail}
              onChangeText={setToEmail}
              editable={!lockRecipient && !sendMut.isPending}
              placeholder="recipient@company.com"
              placeholderTextColor={theme.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              style={[
                styles.input,
                {
                  backgroundColor: lockRecipient ? theme.bgSurfaceAlt : theme.bgSurface,
                  borderColor: theme.border,
                  color: theme.textPrimary,
                },
              ]}
            />
          </View>

          {!lockRecipient ? (
            <View style={styles.fieldBlock}>
              <AppText variant="captionSemiBold">CC (Optional)</AppText>
              <TextInput
                value={ccEmail}
                onChangeText={setCcEmail}
                editable={!sendMut.isPending}
                placeholder="cc1@company.com, cc2@company.com"
                placeholderTextColor={theme.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                style={[
                  styles.input,
                  { backgroundColor: theme.bgSurface, borderColor: theme.border, color: theme.textPrimary },
                ]}
              />
            </View>
          ) : null}

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold">Subject</AppText>
            <TextInput
              value={subject}
              onChangeText={setSubject}
              editable={!sendMut.isPending}
              placeholder="Email subject"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="sentences"
              style={[
                styles.input,
                { backgroundColor: theme.bgSurface, borderColor: theme.border, color: theme.textPrimary },
              ]}
            />
          </View>

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold">Message</AppText>
            <TextInput
              value={body}
              onChangeText={setBody}
              editable={!sendMut.isPending}
              placeholder="Write your message..."
              placeholderTextColor={theme.textMuted}
              autoCapitalize="sentences"
              multiline
              style={[
                styles.textarea,
                { backgroundColor: theme.bgSurface, borderColor: theme.border, color: theme.textPrimary },
              ]}
            />
          </View>

          {errMsg ? <AppBadge label={errMsg} tone="danger" /> : null}

          <View style={styles.footerRow}>
            <View style={styles.footerBtn}>
              <AppButton label="Cancel" variant="outline" onPress={onClose} disabled={sendMut.isPending} />
            </View>
            <View style={styles.footerBtn}>
              <AppButton
                label="Send Email"
                variant="primary"
                loading={sendMut.isPending}
                onPress={() => sendMut.mutate()}
              />
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
  },
  headerTextWrap: { flex: 1, minWidth: 0, gap: 2 },
  scroll: { padding: 16, gap: 14, paddingBottom: 32 },
  fieldBlock: { gap: 6 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  input: {
    minHeight: 48,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  textarea: {
    minHeight: 132,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  footerRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  footerBtn: { flex: 1 },
});
