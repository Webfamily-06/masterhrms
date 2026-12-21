import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { formatShortDate } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi, type EmailMessageSummary } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { downloadAuthenticatedFile } from '@/utils/file-download';
import { isSafeHttpUrl, openSafeUrl } from '@/utils/external-links';
import { notifyError, notifySuccess } from '@/utils/haptics';
import type { MailComposeSeed } from './MailComposeModal';

interface MailReaderModalProps {
  visible: boolean;
  onClose: () => void;
  accountId: string;
  folder: string;
  message: EmailMessageSummary | null;
  onReply: (seed: MailComposeSeed) => void;
  onActionDone?: () => void;
}

function sanitizeEmailHtmlForIframe(rawHtml: string): string {
  const cleaned = String(rawHtml || '')
    .replace(/\0/g, '')
    .replace(/<(script|iframe|object|embed|applet|base|meta|form|input|textarea|button|select|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(script|iframe|object|embed|applet|base|meta|form|input|textarea|button|select|noscript)\b[^>]*\/?>/gi, '')
    .replace(/\s+(?:on[a-zA-Z0-9_-]+|srcdoc|formaction|xlink:href)\s*=\s*(?:"[^"]*"|'[^']*'|`[^`]*`|[^\s>]+)/gi, '')
    .replace(/\s+(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (_m, attr: string, d?: string, s?: string) => {
      const val = (d ?? s ?? '').trim();
      const compact = val.replace(/[\s\u0000-\u001f]+/g, '').toLowerCase();
      if (compact.startsWith('javascript:') || compact.startsWith('vbscript:') || (compact.startsWith('data:') && !/^data:image\/(?:png|jpeg|jpg|gif|webp);base64,/i.test(compact))) {
        return ` ${attr}="#"`;
      }
      return ` ${attr}="${val.replace(/"/g, '&quot;')}"`;
    });
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><base target="_blank"/><style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:15px;line-height:1.55;color:#111827;margin:12px;word-break:break-word;}img{max-width:100%;height:auto;}a{color:#2563eb;}table{max-width:100%;border-collapse:collapse;}</style></head><body>${cleaned}</body></html>`;
}

interface ParsedHtmlBlock {
  type: 'heading' | 'paragraph' | 'bullet' | 'link';
  text: string;
  href?: string;
}

function parseStructuredHtmlBlocks(rawHtml: string): ParsedHtmlBlock[] {
  const stripped = String(rawHtml || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '');
  const blocks: ParsedHtmlBlock[] = [];
  const tokenRegex =
    /<(h[1-6]|li|p|div)\b[^>]*>([\s\S]*?)<\/\1>|<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  const decodeEntities = (s: string) =>
    s
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .trim();

  while ((match = tokenRegex.exec(stripped)) !== null) {
    if (match[3]) {
      const href = match[3].trim();
      const label = decodeEntities(match[4] || href);
      if (label && isSafeHttpUrl(href)) {
        blocks.push({ type: 'link', text: label, href });
      }
    } else if (match[1]) {
      const tag = match[1].toLowerCase();
      const inner = match[2] || '';
      const text = decodeEntities(inner);
      if (text) {
        blocks.push({
          type: tag.startsWith('h') ? 'heading' : tag === 'li' ? 'bullet' : 'paragraph',
          text,
        });
      }
      const innerLinkRe = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      let lm: RegExpExecArray | null;
      while ((lm = innerLinkRe.exec(inner)) !== null) {
        const href = (lm[1] || '').trim();
        const label = decodeEntities(lm[2] || href);
        if (label && isSafeHttpUrl(href)) {
          blocks.push({ type: 'link', text: label, href });
        }
      }
    }
  }
  return blocks;
}

function decodeAndFormatHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<(br|hr)\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function MailReaderModal({
  visible,
  onClose,
  accountId,
  folder,
  message,
  onReply,
  onActionDone,
}: MailReaderModalProps) {
  const theme = useAppTheme();
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [renderMode, setRenderMode] = useState<'rich' | 'plain'>('rich');

  const uid = message?.uid || '';

  const detailQuery = useQuery({
    queryKey: ['mail-message-detail', accountId, folder, uid],
    queryFn: () => hrmsApi.getEmailMessageDetail(accountId, uid, folder),
    enabled: visible && Boolean(accountId && uid),
  });

  const actionMut = useMutation({
    mutationFn: (action: 'star' | 'unstar' | 'archive' | 'trash' | 'report_spam') =>
      hrmsApi.bulkEmailMessages(accountId, {
        action,
        uids: [uid],
        folder,
      }),
    onSuccess: (_res, action) => {
      void notifySuccess();
      onActionDone?.();
      if (action === 'archive' || action === 'trash' || action === 'report_spam') {
        onClose();
      } else {
        void detailQuery.refetch();
      }
    },
    onError: (err: unknown) => {
      void notifyError();
      setNotice(err instanceof Error ? err.message : 'Unable to update message.');
    },
  });

  const convertTaskMut = useMutation({
    mutationFn: async () => {
      const subjectText = detail?.subject || message?.subject || 'Email Follow-up';
      const bodyText = readableBody.slice(0, 800);
      const created = await hrmsApi.createTodoItem(`Follow up: ${subjectText}`, {
        priority: 'medium',
        description: `From: ${detail?.from || message?.from || ''}\n\n${bodyText}`,
      });
      const todoId = String((created as Record<string, unknown>)?.id || '');
      if (todoId) {
        await hrmsApi
          .linkEmailEntity(accountId, uid, {
            entityType: 'todo',
            entityId: todoId,
            entityLabel: subjectText,
            subject: subjectText,
          })
          .catch(() => {});
      }
    },
    onSuccess: () => {
      void notifySuccess();
      setNotice('Converted to Workspace Task.');
    },
    onError: (err: unknown) => {
      void notifyError();
      setNotice(err instanceof Error ? err.message : 'Unable to convert email to task.');
    },
  });

  const detail = detailQuery.data;
  const rawHtml = detail?.html || '';
  const hasHtmlBody = Boolean(rawHtml && /<[a-z][\s\S]*>/i.test(rawHtml));
  const sanitizedIframeDoc = useMemo(
    () => (hasHtmlBody ? sanitizeEmailHtmlForIframe(rawHtml) : ''),
    [hasHtmlBody, rawHtml]
  );
  const structuredBlocks = useMemo(
    () => (hasHtmlBody && Platform.OS !== 'web' ? parseStructuredHtmlBlocks(rawHtml) : []),
    [hasHtmlBody, rawHtml]
  );
  const readableBody =
    (detail?.text || detail?.body || '').trim() ||
    (rawHtml ? decodeAndFormatHtml(rawHtml) : '') ||
    message?.snippet ||
    message?.preview ||
    '(No message content)';

  const fromStr = String(detail?.from || message?.from || 'Unknown Sender');
  const toStr = Array.isArray(detail?.to) ? detail.to.join(', ') : String(detail?.to || message?.to || '');
  const ccStr = Array.isArray(detail?.cc) ? detail.cc.join(', ') : String(detail?.cc || '');
  const attachments = detail?.attachments || [];
  const isStarred = Boolean(detail?.starred ?? detail?.isStarred ?? message?.starred);

  const handleDownloadAttachment = async (attId: string, filename: string, mimeType?: string) => {
    setDownloadingId(attId);
    const path = hrmsApi.getEmailAttachmentDownloadPath(accountId, uid, attId, folder);
    const res = await downloadAuthenticatedFile(path, filename || `attachment-${attId}`, { mimeType });
    setDownloadingId(null);
    if (!res.ok) {
      void notifyError();
      setNotice(res.error || 'Failed to download attachment.');
    } else {
      void notifySuccess();
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.bgCanvas }]} edges={['top', 'bottom']}>
        <View style={[styles.header, { backgroundColor: theme.bgSurface, borderBottomColor: theme.border }]}>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.iconBtn}>
            <AppSymbol name="xmark" size={18} color={theme.textPrimary} weight="semibold" />
          </Pressable>
          <View style={styles.headerText}>
            <AppText variant="cardTitle" numberOfLines={1}>
              {detail?.subject || message?.subject || '(No Subject)'}
            </AppText>
            <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
              {formatShortDate(detail?.date || message?.date)}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isStarred ? 'Unstar message' : 'Star message'}
            onPress={() => actionMut.mutate(isStarred ? 'unstar' : 'star')}
            style={styles.iconBtn}
          >
            <AppSymbol
              name={isStarred ? 'star.fill' : 'star'}
              size={20}
              color={isStarred ? theme.warning : theme.textMuted}
            />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {notice ? <AppBadge label={notice} tone="info" /> : null}

          <AppCard padding={14} style={styles.metaCard}>
            <AppText variant="bodySemiBold" style={styles.text16}>
              From: {fromStr}
            </AppText>
            {toStr ? (
              <AppText variant="caption" color={theme.textSecondary}>
                To: {toStr}
              </AppText>
            ) : null}
            {ccStr ? (
              <AppText variant="caption" color={theme.textSecondary}>
                CC: {ccStr}
              </AppText>
            ) : null}
          </AppCard>

          {detailQuery.isLoading ? (
            <ApprovalCardSkeleton count={2} />
          ) : detailQuery.isError ? (
            <ErrorState
              message="Unable to load full message body."
              onRetry={() => void detailQuery.refetch()}
            />
          ) : (
            <AppCard padding={16}>
              {hasHtmlBody ? (
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 10 }}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setRenderMode((m) => (m === 'rich' ? 'plain' : 'rich'))}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: 12,
                      justifyContent: 'center',
                      borderRadius: Radius.md,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: theme.border,
                    }}
                  >
                    <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                      {renderMode === 'rich' ? 'View Plain Text' : 'View Formatted HTML'}
                    </AppText>
                  </Pressable>
                </View>
              ) : null}

              {hasHtmlBody && renderMode === 'rich' && Platform.OS === 'web' ? (
                React.createElement('iframe', {
                  title: 'Email HTML Content',
                  sandbox: 'allow-popups allow-popups-to-escape-sandbox',
                  srcDoc: sanitizedIframeDoc,
                  style: {
                    width: '100%',
                    minHeight: 360,
                    border: 0,
                    borderRadius: 10,
                    backgroundColor: '#ffffff',
                  },
                })
              ) : hasHtmlBody && renderMode === 'rich' && structuredBlocks.length > 0 ? (
                <View style={{ gap: 10 }}>
                  {structuredBlocks.map((blk, i) =>
                    blk.type === 'heading' ? (
                      <AppText key={i} variant="cardTitle" color={theme.textPrimary}>
                        {blk.text}
                      </AppText>
                    ) : blk.type === 'link' && blk.href ? (
                      <Pressable
                        key={i}
                        accessibilityRole="link"
                        onPress={() => void openSafeUrl(blk.href)}
                        style={{ minHeight: 44, justifyContent: 'center' }}
                      >
                        <AppText variant="bodySemiBold" color={theme.brandPrimary}>
                          {blk.text} ↗
                        </AppText>
                      </Pressable>
                    ) : (
                      <AppText key={i} variant="body" style={styles.bodyText} color={theme.textPrimary}>
                        {blk.type === 'bullet' ? `• ${blk.text}` : blk.text}
                      </AppText>
                    )
                  )}
                </View>
              ) : (
                <AppText variant="body" style={styles.bodyText} color={theme.textPrimary}>
                  {readableBody}
                </AppText>
              )}
            </AppCard>
          )}

          {attachments.length > 0 ? (
            <AppCard padding={14} style={styles.attCard}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                Attachments ({attachments.length})
              </AppText>
              {attachments.map((att, idx) => {
                const attId = String(att.attachmentId || att.id || idx);
                return (
                  <Pressable
                    key={attId}
                    accessibilityRole="button"
                    disabled={downloadingId === attId}
                    onPress={() => void handleDownloadAttachment(attId, att.filename, att.contentType || att.mimeType)}
                    style={[styles.attRow, { borderColor: theme.border, backgroundColor: theme.bgCanvas }]}
                  >
                    <View style={styles.headerText}>
                      <AppText variant="bodySemiBold" numberOfLines={1}>
                        {att.filename || `Attachment ${idx + 1}`}
                      </AppText>
                      <AppText variant="caption" color={theme.textSecondary}>
                        {att.size ? `${Math.max(1, Math.round(att.size / 1024))} KB · ` : ''}
                        {downloadingId === attId ? 'Downloading...' : 'Tap to download / share'}
                      </AppText>
                    </View>
                    <AppSymbol name="arrow.down.circle" size={20} color={theme.brandPrimary} />
                  </Pressable>
                );
              })}
            </AppCard>
          ) : null}

          <View style={styles.actionGrid}>
            <View style={styles.halfBtn}>
              <AppButton
                label="Reply"
                variant="primary"
                onPress={() =>
                  onReply({
                    title: 'Reply',
                    to: fromStr,
                    subject: `Re: ${detail?.subject || message?.subject || ''}`,
                    inReplyTo: detail?.internetMessageId,
                    body: `\n\n--- On ${formatShortDate(detail?.date || message?.date)}, ${fromStr} wrote ---\n${readableBody.slice(0, 600)}`,
                  })
                }
              />
            </View>
            <View style={styles.halfBtn}>
              <AppButton
                label="Reply All"
                variant="soft"
                onPress={() =>
                  onReply({
                    title: 'Reply All',
                    to: fromStr,
                    cc: [toStr, ccStr].filter(Boolean).join(', '),
                    subject: `Re: ${detail?.subject || message?.subject || ''}`,
                    inReplyTo: detail?.internetMessageId,
                    body: `\n\n--- On ${formatShortDate(detail?.date || message?.date)}, ${fromStr} wrote ---\n${readableBody.slice(0, 600)}`,
                  })
                }
              />
            </View>
          </View>

          <View style={styles.actionGrid}>
            <View style={styles.halfBtn}>
              <AppButton
                label="Forward"
                variant="outline"
                onPress={() =>
                  onReply({
                    title: 'Forward Email',
                    to: '',
                    subject: `Fwd: ${detail?.subject || message?.subject || ''}`,
                    body: `\n\n--- Forwarded Message ---\nFrom: ${fromStr}\nSubject: ${detail?.subject || message?.subject || ''}\n\n${readableBody}`,
                  })
                }
              />
            </View>
            <View style={styles.halfBtn}>
              <AppButton
                label="To Task"
                variant="soft"
                loading={convertTaskMut.isPending}
                onPress={() => convertTaskMut.mutate()}
              />
            </View>
          </View>

          <View style={styles.actionGrid}>
            <View style={styles.halfBtn}>
              <AppButton
                label="Add Event"
                variant="outline"
                onPress={() => {
                  onClose();
                  router.push(
                    `/sheets/calendar-event-form?title=${encodeURIComponent(
                      detail?.subject || message?.subject || 'Email Meeting'
                    )}` as never
                  );
                }}
              />
            </View>
            <View style={styles.halfBtn}>
              <AppButton
                label="Archive"
                variant="outline"
                disabled={actionMut.isPending}
                onPress={() => actionMut.mutate('archive')}
              />
            </View>
          </View>

          <View style={styles.actionGrid}>
            <View style={styles.halfBtn}>
              <AppButton
                label="Report Spam"
                variant="outline"
                disabled={actionMut.isPending}
                onPress={() => actionMut.mutate('report_spam')}
              />
            </View>
            <View style={styles.halfBtn}>
              <AppButton
                label="Delete"
                variant="danger"
                disabled={actionMut.isPending}
                onPress={() => actionMut.mutate('trash')}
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
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  scroll: { padding: 16, gap: 14, paddingBottom: 36 },
  metaCard: { gap: 4 },
  text16: { fontSize: 16 },
  bodyText: { fontSize: 16, lineHeight: 24 },
  attCard: { gap: 10 },
  attRow: {
    minHeight: 50,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  actionGrid: { flexDirection: 'row', gap: 10 },
  halfBtn: { flex: 1 },
});
