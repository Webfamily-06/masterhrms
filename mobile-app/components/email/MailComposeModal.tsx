import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi, type HybridMailAttachmentPayload, type MailFormAttachmentInput } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { pickProofAttachment } from '@/utils/attachment-picker';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { MobileMailSenderSelect } from './MobileMailSenderSelect';

export interface MailComposeSeed {
  to?: string;
  cc?: string;
  bcc?: string;
  subject?: string;
  body?: string;
  inReplyTo?: string;
  title?: string;
}

interface MailComposeModalProps {
  visible: boolean;
  onClose: () => void;
  activeAccountId?: string | null;
  seed?: MailComposeSeed | null;
  onSent?: () => void;
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .trim();
}

export function MailComposeModal({
  visible,
  onClose,
  activeAccountId,
  seed,
  onSent,
}: MailComposeModalProps) {
  const theme = useAppTheme();
  const [senderId, setSenderId] = useState('platform');
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [bcc, setBcc] = useState('');
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [attachments, setAttachments] = useState<MailFormAttachmentInput[]>([]);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setTo(seed?.to ?? '');
    setCc(seed?.cc ?? '');
    setBcc(seed?.bcc ?? '');
    setShowCcBcc(Boolean(seed?.cc || seed?.bcc));
    setSubject(seed?.subject ?? '');
    setBody(seed?.body ?? '');
    setAttachments([]);
    setErrMsg(null);
    if (activeAccountId) {
      setSenderId(`account:${activeAccountId}`);
    } else {
      setSenderId('platform');
    }
  }, [activeAccountId, seed, visible]);

  const toToken = to.split(/[;,]/).pop()?.trim() || '';
  const autoQuery = useQuery({
    queryKey: ['mail-recipient-suggest', toToken],
    queryFn: () => hrmsApi.autocompleteEmailRecipients(toToken),
    enabled: visible && toToken.length >= 2,
    staleTime: 15_000,
  });

  const signaturesQuery = useQuery({
    queryKey: ['mail-signatures', activeAccountId],
    queryFn: () => hrmsApi.getEmailSignatures(String(activeAccountId)),
    enabled: visible && Boolean(activeAccountId),
    staleTime: 60_000,
  });

  const handleAddAttachment = async (source: 'document' | 'library') => {
    try {
      const picked = await pickProofAttachment(source);
      if (!picked) return;
      if (attachments.length >= 5) {
        setErrMsg('Up to 5 attachments can be attached per message.');
        return;
      }
      let base64 = '';
      if (picked.dataUrl.includes(';base64,')) {
        base64 = picked.dataUrl.split(';base64,')[1] || '';
      } else if (Platform.OS !== 'web' && picked.uri) {
        base64 = await FileSystem.readAsStringAsync(picked.uri, {
          encoding: 'base64' as never,
        }).catch(() => '');
      }
      setAttachments((prev) => [
        ...prev,
        {
          filename: picked.name,
          uri: picked.uri,
          contentBase64: base64 || undefined,
          mimeType: picked.mimeType,
        },
      ]);
      setErrMsg(null);
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to attach file.');
    }
  };

  const sendMut = useMutation({
    mutationFn: async () => {
      if (!to.trim()) throw new Error('Enter at least one recipient email.');
      if (!subject.trim()) throw new Error('Enter a subject line.');

      const useDirectAccount =
        senderId.startsWith('account:') && senderId.replace('account:', '') === activeAccountId && activeAccountId;

      if (useDirectAccount) {
        return hrmsApi.sendEmailMessage(activeAccountId, {
          to: to.trim(),
          cc: cc.trim() || undefined,
          bcc: bcc.trim() || undefined,
          inReplyTo: seed?.inReplyTo,
          subject: subject.trim(),
          body: body.trim() || ' ',
          attachments,
        });
      }

      const hybridAtts: HybridMailAttachmentPayload[] = attachments
        .filter((a) => Boolean(a.contentBase64))
        .map((a) => ({
          filename: a.filename,
          contentBase64: a.contentBase64!,
          contentType: a.mimeType,
        }));

      return hrmsApi.sendHybridMail({
        requestedSenderId: senderId || 'platform',
        sourceModule: 'general',
        to: to
          .split(/[;,]/)
          .map((s) => s.trim())
          .filter(Boolean),
        cc: cc.trim()
          ? cc
              .split(/[;,]/)
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
        bcc: bcc.trim()
          ? bcc
              .split(/[;,]/)
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
        subject: subject.trim(),
        text: body.trim() || ' ',
        attachments: hybridAtts.length > 0 ? hybridAtts : undefined,
        idempotencyKey: `mail-compose-${Date.now()}`,
      });
    },
    onSuccess: () => {
      void notifySuccess();
      onSent?.();
      onClose();
    },
    onError: (err: unknown) => {
      void notifyError();
      setErrMsg(err instanceof Error ? err.message : 'Unable to send email.');
    },
  });

  const applySuggestion = (emailAddr: string) => {
    const parts = to.split(/[;,]/);
    parts[parts.length - 1] = ` ${emailAddr}`;
    setTo(`${parts.map((p) => p.trim()).filter(Boolean).join(', ')}, `);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.bgCanvas }]} edges={['top', 'bottom']}>
        <View style={[styles.header, { backgroundColor: theme.bgSurface, borderBottomColor: theme.border }]}>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeBtn}>
            <AppSymbol name="xmark" size={18} color={theme.textPrimary} weight="semibold" />
          </Pressable>
          <AppText variant="cardTitle" style={styles.headerTitle}>
            {seed?.title || 'Compose Email'}
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowCcBcc((p) => !p)}
            style={styles.ccToggleBtn}
          >
            <AppText variant="captionSemiBold" color={theme.brandPrimary}>
              {showCcBcc ? 'Hide CC/BCC' : 'CC / BCC'}
            </AppText>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <MobileMailSenderSelect
            module="general"
            value={senderId}
            onChange={setSenderId}
            disabled={sendMut.isPending}
          />

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold">To *</AppText>
            <TextInput
              value={to}
              onChangeText={setTo}
              placeholder="name@company.com (comma separated)"
              placeholderTextColor={theme.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, { backgroundColor: theme.bgSurface, borderColor: theme.border, color: theme.textPrimary }]}
            />
            {(autoQuery.data || []).length > 0 ? (
              <View style={styles.suggestWrap}>
                {(autoQuery.data || []).slice(0, 4).map((s, idx) => (
                  <Pressable
                    key={`${s.email}-${idx}`}
                    accessibilityRole="button"
                    onPress={() => applySuggestion(s.email)}
                    style={[styles.suggestChip, { backgroundColor: theme.bgBrandSoft, borderColor: theme.border }]}
                  >
                    <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                      + {s.name ? `${s.name} (${s.email})` : s.email}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>

          {showCcBcc ? (
            <>
              <View style={styles.fieldBlock}>
                <AppText variant="captionSemiBold">CC</AppText>
                <TextInput
                  value={cc}
                  onChangeText={setCc}
                  placeholder="cc@company.com"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={[styles.input, { backgroundColor: theme.bgSurface, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </View>
              <View style={styles.fieldBlock}>
                <AppText variant="captionSemiBold">BCC</AppText>
                <TextInput
                  value={bcc}
                  onChangeText={setBcc}
                  placeholder="bcc@company.com"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={[styles.input, { backgroundColor: theme.bgSurface, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </View>
            </>
          ) : null}

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold">Subject *</AppText>
            <TextInput
              value={subject}
              onChangeText={setSubject}
              placeholder="Email subject"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="sentences"
              style={[styles.input, { backgroundColor: theme.bgSurface, borderColor: theme.border, color: theme.textPrimary }]}
            />
          </View>

          {(signaturesQuery.data || []).length > 0 ? (
            <View style={styles.fieldBlock}>
              <AppText variant="captionSemiBold">Insert Signature</AppText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {(signaturesQuery.data || []).map((sig, idx) => (
                  <Pressable
                    key={String(sig.id || idx)}
                    accessibilityRole="button"
                    onPress={() => {
                      const plain = stripHtmlTags(String(sig.htmlBody || ''));
                      if (plain) setBody((prev) => `${prev.trimEnd()}\n\n--\n${plain}`);
                    }}
                    style={[styles.suggestChip, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
                  >
                    <AppText variant="captionSemiBold" color={theme.textPrimary}>
                      + {String(sig.name || 'Signature')}
                    </AppText>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold">Message Body</AppText>
            <TextInput
              value={body}
              onChangeText={setBody}
              placeholder="Write your email..."
              placeholderTextColor={theme.textMuted}
              multiline
              style={[styles.textarea, { backgroundColor: theme.bgSurface, borderColor: theme.border, color: theme.textPrimary }]}
            />
          </View>

          <View style={styles.fieldBlock}>
            <AppText variant="captionSemiBold">Attachments ({attachments.length}/5)</AppText>
            <View style={styles.row}>
              <View style={styles.flex1}>
                <AppButton
                  label="Attach Document"
                  variant="soft"
                  onPress={() => void handleAddAttachment('document')}
                />
              </View>
              <View style={styles.flex1}>
                <AppButton
                  label="Attach Photo"
                  variant="outline"
                  onPress={() => void handleAddAttachment('library')}
                />
              </View>
            </View>
            {attachments.map((att, idx) => (
              <View
                key={`${att.filename}-${idx}`}
                style={[styles.attRow, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
              >
                <AppText variant="body" style={styles.attName} numberOfLines={1}>
                  {att.filename}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                  style={styles.removeBtn}
                >
                  <AppText variant="captionSemiBold" color={theme.danger}>
                    Remove
                  </AppText>
                </Pressable>
              </View>
            ))}
          </View>

          {errMsg ? <AppBadge label={errMsg} tone="danger" /> : null}

          <AppButton
            label="Send Email"
            variant="primary"
            loading={sendMut.isPending}
            onPress={() => sendMut.mutate()}
          />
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
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1 },
  ccToggleBtn: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' },
  scroll: { padding: 16, gap: 14, paddingBottom: 32 },
  fieldBlock: { gap: 6 },
  input: {
    minHeight: 48,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  textarea: {
    minHeight: 160,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  suggestWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  chipRow: { flexDirection: 'row', gap: 8 },
  suggestChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', gap: 10 },
  flex1: { flex: 1 },
  attRow: {
    minHeight: 46,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  attName: { flex: 1, fontSize: 16 },
  removeBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
});
