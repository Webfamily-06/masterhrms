import React, { memo, useRef } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';
import type { ChatMessage } from '@/types/chat';
import { impactLight } from '@/utils/haptics';

export interface MessageBubbleProps {
  message: ChatMessage;
  isGroup: boolean;
  showDateDivider?: string | null;
  highlighted?: boolean;
  canClosePoll?: boolean;
  onReply: (msg: ChatMessage) => void;
  onLongPress: (msg: ChatMessage) => void;
  onToggleReaction: (msg: ChatMessage, emoji: string) => void;
  onOpenReactions: (msg: ChatMessage) => void;
  onOpenSeenBy: (msg: ChatMessage) => void;
  onOpenEditHistory: (msg: ChatMessage) => void;
  onVotePoll: (msg: ChatMessage, optionId: string) => void;
  onClosePoll: (msg: ChatMessage) => void;
  onRetryFailed?: (msg: ChatMessage) => void;
  onCallBack?: (callType: 'audio' | 'video') => void;
  onOpenThread?: (msg: ChatMessage) => void;
  renderAttachments?: (msg: ChatMessage) => React.ReactNode;
  renderVoiceNote?: (msg: ChatMessage) => React.ReactNode;
}

function formatMsgTime(raw: string): string {
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

async function openExternalMaps(lat: number, lng: number, label?: string) {
  const encoded = encodeURIComponent(label || 'Shared Location');
  const webUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  if (Platform.OS === 'web') {
    try {
      const opened = globalThis.window?.open?.(webUrl, '_blank', 'noopener,noreferrer');
      if (opened) return;
    } catch {
      // fall through
    }
    void Linking.openURL(webUrl);
    return;
  }

  if (Platform.OS === 'android') {
    const geoUrl = `geo:${lat},${lng}?q=${lat},${lng}(${encoded})`;
    try {
      const canGeo = await Linking.canOpenURL(geoUrl);
      if (canGeo) {
        await Linking.openURL(geoUrl);
        return;
      }
    } catch {
      // fallback to web URL
    }
    void Linking.openURL(webUrl);
    return;
  }

  // iOS: prefer Google Maps app if installed, else Apple Maps app, else browser
  const iosCandidates = [
    `comgooglemaps://?q=${lat},${lng}&center=${lat},${lng}`,
    `maps://?ll=${lat},${lng}&q=${encoded}`,
    `https://maps.apple.com/?ll=${lat},${lng}&q=${encoded}`,
  ];
  for (const candidate of iosCandidates) {
    try {
      if (await Linking.canOpenURL(candidate)) {
        await Linking.openURL(candidate);
        return;
      }
    } catch {
      // try next
    }
  }
  void Linking.openURL(webUrl);
}

function GoogleMapPreview({
  latitude,
  longitude,
  placeName,
}: {
  latitude: number;
  longitude: number;
  placeName?: string;
}) {
  const theme = useAppTheme();
  const embedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(
    `${latitude},${longitude}`
  )}&z=15&output=embed`;

  if (Platform.OS === 'web') {
    return (
      <View style={styles.mapPreview}>
        {React.createElement('iframe', {
          title: placeName || 'Shared Location Map',
          src: embedUrl,
          width: '100%',
          height: '100%',
          loading: 'lazy',
          referrerPolicy: 'no-referrer-when-downgrade',
          style: { border: 0, width: '100%', height: '100%', display: 'block' },
        })}
      </View>
    );
  }

  return (
    <View style={[styles.nativeMapPlaceholder, { backgroundColor: theme.bgBrandSoft }]}>
      <AppSymbol name="mappin.and.ellipse" size={28} color={theme.danger} />
      <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
        {placeName || 'Shared Location'}
      </AppText>
    </View>
  );
}

export const MessageBubble = memo(function MessageBubble({
  message,
  isGroup,
  showDateDivider,
  highlighted,
  canClosePoll,
  onReply,
  onLongPress,
  onToggleReaction,
  onOpenReactions,
  onOpenSeenBy,
  onOpenEditHistory,
  onVotePoll,
  onClosePoll,
  onRetryFailed,
  onCallBack,
  onOpenThread,
  renderAttachments,
  renderVoiceNote,
}: MessageBubbleProps) {
  const theme = useAppTheme();
  const translateX = useSharedValue(0);
  const triggered = useSharedValue(false);
  const webHoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearWebHold = () => {
    if (webHoldTimerRef.current) {
      clearTimeout(webHoldTimerRef.current);
      webHoldTimerRef.current = null;
    }
  };

  const triggerLongPress = () => {
    if (message.isDeleted) return;
    void impactLight();
    onLongPress(message);
  };

  const fireReply = () => {
    void impactLight();
    onReply(message);
  };

  const panGesture = Gesture.Pan()
    .minDistance(18)
    .activeOffsetX([18, 999])
    .failOffsetY([-14, 14])
    .onUpdate((e) => {
      const clamped = Math.max(0, Math.min(72, e.translationX));
      translateX.value = clamped;
      if (clamped >= 52 && !triggered.value) {
        triggered.value = true;
        runOnJS(fireReply)();
      }
    })
    .onEnd(() => {
      translateX.value = withSpring(0, { damping: 20, stiffness: 280 });
      triggered.value = false;
    });

  const slideStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  if (message.isSystemEvent) {
    const meta = message.eventMetadata || {};
    const isCallEvent =
      message.systemEventType?.includes('call') ||
      typeof meta.callType === 'string' ||
      typeof meta.callId === 'string';
    const callType: 'audio' | 'video' = String(meta.callType || 'audio') === 'video' ? 'video' : 'audio';
    const actorAvatar =
      (typeof meta.actorAvatar === 'string' && meta.actorAvatar) ||
      (typeof meta.callerAvatar === 'string' && meta.callerAvatar) ||
      message.senderAvatar;

    return (
      <View style={styles.systemWrap}>
        {showDateDivider ? (
          <View style={[styles.datePill, { backgroundColor: theme.bgSurfaceAlt }]}>
            <AppText variant="micro" color={theme.textMuted}>
              {showDateDivider}
            </AppText>
          </View>
        ) : null}
        <Pressable
          disabled={!isCallEvent || !onCallBack}
          onPress={() => isCallEvent && onCallBack?.(callType)}
          style={[
            styles.systemPill,
            { backgroundColor: theme.bgSurface, borderColor: theme.border },
          ]}
        >
          {actorAvatar || message.senderName ? (
            <UserAvatar name={message.senderName || 'System'} avatarUrl={actorAvatar} size={20} />
          ) : null}
          {isCallEvent ? (
            <AppSymbol
              name={callType === 'video' ? 'video.fill' : 'phone.fill'}
              size={13}
              color={theme.brandPrimary}
            />
          ) : null}
          <AppText variant="micro" color={theme.textSecondary} style={styles.flexShrink}>
            {message.content || 'System update'}
          </AppText>
          {isCallEvent && onCallBack ? (
            <AppText variant="micro" color={theme.brandPrimary}>
              Call back
            </AppText>
          ) : null}
        </Pressable>
      </View>
    );
  }

  const mine = message.mine;
  const bubbleBg = mine ? theme.brandPrimary : theme.bgSurface;
  const textColor = mine ? theme.textOnBrand : theme.textPrimary;
  const mutedColor = mine ? 'rgba(255,255,255,0.78)' : theme.textMuted;

  const totalPollVotes = message.poll
    ? Math.max(
        message.poll.totalVotes || 0,
        message.poll.options.reduce((acc, o) => acc + o.votes, 0)
      )
    : 0;

  return (
    <View style={styles.outerWrap}>
      {showDateDivider ? (
        <View style={styles.dateWrap}>
          <View style={[styles.datePill, { backgroundColor: theme.bgSurfaceAlt }]}>
            <AppText variant="micro" color={theme.textMuted}>
              {showDateDivider}
            </AppText>
          </View>
        </View>
      ) : null}

      <GestureDetector gesture={panGesture}>
        <Animated.View
          style={[
            styles.row,
            mine ? styles.rowMine : styles.rowOther,
            slideStyle,
          ]}
        >
          {!mine ? (
            <UserAvatar
              name={message.senderName || 'Colleague'}
              avatarUrl={message.senderAvatar}
              size={30}
              style={styles.bubbleAvatar}
            />
          ) : null}

          <Pressable
            testID={`chat-msg-bubble-${message.id}`}
            onLongPress={triggerLongPress}
            onPressIn={() => {
              if (Platform.OS !== 'web' || message.isDeleted) return;
              clearWebHold();
              webHoldTimerRef.current = setTimeout(() => {
                webHoldTimerRef.current = null;
                triggerLongPress();
              }, 420);
            }}
            onPressOut={clearWebHold}
            {...(Platform.OS === 'web'
              ? ({
                  onContextMenu: (ev: { preventDefault?: () => void }) => {
                    ev.preventDefault?.();
                    clearWebHold();
                    triggerLongPress();
                  },
                } as Record<string, unknown>)
              : {})}
            delayLongPress={320}
            style={[
              styles.bubble,
              {
                backgroundColor: bubbleBg,
                borderColor: highlighted ? theme.warning : mine ? theme.brandPrimary : theme.border,
                borderWidth: highlighted ? 2 : StyleSheet.hairlineWidth,
              },
            ]}
          >
            {/* Group Sender Name & Forwarded Label */}
            {!mine && isGroup && message.senderName ? (
              <AppText variant="micro" color={theme.brandPrimary} numberOfLines={1}>
                {message.senderName}
              </AppText>
            ) : null}

            {message.forwardedFrom ? (
              <View style={styles.metaRow}>
                <AppSymbol name="arrowshape.turn.up.right" size={11} color={mutedColor} />
                <AppText variant="micro" color={mutedColor}>
                  {`Forwarded · ${message.forwardedFrom}`}
                </AppText>
              </View>
            ) : null}

            {/* Reply-To Snapshot WITH Sender Avatar */}
            {message.replyTo ? (
              <View
                style={[
                  styles.replyBox,
                  {
                    backgroundColor: mine ? 'rgba(255,255,255,0.14)' : theme.bgSurfaceAlt,
                    borderLeftColor: mine ? theme.textOnBrand : theme.brandPrimary,
                  },
                ]}
              >
                <View style={styles.replyHeader}>
                  <UserAvatar
                    name={message.replyTo.senderName}
                    avatarUrl={message.replyTo.senderAvatar}
                    size={16}
                  />
                  <AppText variant="micro" color={mine ? theme.textOnBrand : theme.brandPrimary} numberOfLines={1}>
                    {message.replyTo.senderName}
                  </AppText>
                </View>
                <AppText variant="micro" color={mutedColor} numberOfLines={2}>
                  {message.replyTo.content ||
                    (message.replyTo.hasVoiceNote
                      ? 'Voice note'
                      : message.replyTo.hasAttachment
                        ? 'Attachment'
                        : 'Message')}
                </AppText>
              </View>
            ) : null}

            {/* Deleted Tombstone OR Active Content */}
            {message.isDeleted ? (
              <View style={styles.metaRow}>
                <AppSymbol name="nosign" size={13} color={mutedColor} />
                <AppText variant="caption" color={mutedColor} style={styles.italic}>
                  This message was deleted
                </AppText>
              </View>
            ) : (
              <>
                {message.attachments.length > 0 && renderAttachments ? renderAttachments(message) : null}
                {message.voiceNote && renderVoiceNote ? renderVoiceNote(message) : null}

                {/* Location Card (Interactive Google Maps iframe on Web + Native Pin Card + Open Maps) */}
                {message.location ? (
                  <View
                    style={[
                      styles.locationCard,
                      {
                        backgroundColor: mine ? 'rgba(255,255,255,0.14)' : theme.bgCanvas,
                        borderColor: mine ? 'rgba(255,255,255,0.22)' : theme.border,
                      },
                    ]}
                  >
                    <GoogleMapPreview
                      latitude={message.location.latitude}
                      longitude={message.location.longitude}
                      placeName={message.location.placeName}
                    />
                    <Pressable
                      onPress={() =>
                        void openExternalMaps(
                          message.location!.latitude,
                          message.location!.longitude,
                          message.location!.placeName || message.location!.address
                        )
                      }
                      onLongPress={triggerLongPress}
                      delayLongPress={320}
                      style={styles.locationBody}
                    >
                      <View style={styles.metaRow}>
                        <AppSymbol name="mappin.and.ellipse" size={14} color={mine ? theme.textOnBrand : theme.danger} />
                        <AppText variant="captionSemiBold" color={textColor} numberOfLines={1} style={styles.flexShrink}>
                          {message.location.placeName || 'Shared Location'}
                        </AppText>
                        {message.location.isLive ? (
                          <View style={[styles.livePill, { backgroundColor: theme.success }]}>
                            <AppText variant="micro" color={theme.textOnBrand}>LIVE</AppText>
                          </View>
                        ) : null}
                      </View>
                      {message.location.address ? (
                        <AppText variant="micro" color={mutedColor} numberOfLines={2}>
                          {message.location.address}
                        </AppText>
                      ) : null}
                      <AppText variant="micro" color={mine ? theme.textOnBrand : theme.brandPrimary}>
                        Open in Google Maps →
                      </AppText>
                    </Pressable>
                  </View>
                ) : null}

                {/* Interactive Poll Card */}
                {message.poll ? (
                  <View
                    style={[
                      styles.pollCard,
                      {
                        backgroundColor: mine ? 'rgba(255,255,255,0.12)' : theme.bgCanvas,
                        borderColor: mine ? 'rgba(255,255,255,0.2)' : theme.border,
                      },
                    ]}
                  >
                    <View style={styles.metaRow}>
                      <AppSymbol name="chart.bar.fill" size={14} color={mine ? theme.textOnBrand : theme.brandPrimary} />
                      <AppText variant="captionSemiBold" color={textColor} style={styles.flexShrink}>
                        {message.poll.question}
                      </AppText>
                    </View>
                    {message.poll.options.map((opt) => {
                      const pct = totalPollVotes > 0 ? Math.round((opt.votes / totalPollVotes) * 100) : 0;
                      return (
                        <Pressable
                          key={opt.id}
                          disabled={Boolean(message.poll?.isClosed)}
                          onPress={() => onVotePoll(message, opt.id)}
                          style={[
                            styles.pollOption,
                            {
                              borderColor: opt.votedByMe
                                ? mine
                                  ? theme.textOnBrand
                                  : theme.brandPrimary
                                : mine
                                  ? 'rgba(255,255,255,0.25)'
                                  : theme.border,
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.pollBarFill,
                              {
                                width: `${pct}%`,
                                backgroundColor: mine
                                  ? 'rgba(255,255,255,0.22)'
                                  : theme.bgBrandSoft,
                              },
                            ]}
                          />
                          <View style={styles.pollOptionRow}>
                            <AppText variant="caption" color={textColor} style={styles.flexShrink}>
                              {opt.votedByMe ? `✓ ${opt.text}` : opt.text}
                            </AppText>
                            <AppText variant="micro" color={mutedColor} tabular>
                              {`${opt.votes} (${pct}%)`}
                            </AppText>
                          </View>
                        </Pressable>
                      );
                    })}
                    <View style={styles.pollFooter}>
                      <AppText variant="micro" color={mutedColor}>
                        {`${totalPollVotes} vote${totalPollVotes === 1 ? '' : 's'}${message.poll.isClosed ? ' · Closed' : ''}${message.poll.isAnonymous ? ' · Anonymous' : ''}`}
                      </AppText>
                      {!message.poll.isClosed && canClosePoll ? (
                        <Pressable onPress={() => onClosePoll(message)}>
                          <AppText variant="micro" color={mine ? theme.textOnBrand : theme.danger}>
                            Close Poll
                          </AppText>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                ) : null}

                {/* Text Content (hidden when location card already displays the shared place cleanly without raw lat/lng) */}
                {message.content && !message.location ? (
                  <AppText variant="body" color={textColor}>
                    {message.content}
                  </AppText>
                ) : null}

                {/* URL Link Previews */}
                {message.urlPreviews.map((preview, idx) => (
                  <Pressable
                    key={`${preview.url}-${idx}`}
                    onPress={() => void WebBrowser.openBrowserAsync(preview.url)}
                    style={[
                      styles.linkPreview,
                      {
                        backgroundColor: mine ? 'rgba(255,255,255,0.12)' : theme.bgCanvas,
                        borderColor: mine ? 'rgba(255,255,255,0.2)' : theme.border,
                      },
                    ]}
                  >
                    {preview.image ? (
                      <Image source={{ uri: preview.image }} style={styles.linkImage} contentFit="cover" />
                    ) : null}
                    <View style={styles.linkBody}>
                      <AppText variant="captionSemiBold" color={textColor} numberOfLines={1}>
                        {preview.title || preview.siteName || preview.url}
                      </AppText>
                      {preview.description ? (
                        <AppText variant="micro" color={mutedColor} numberOfLines={2}>
                          {preview.description}
                        </AppText>
                      ) : null}
                    </View>
                  </Pressable>
                ))}
              </>
            )}

            {/* Thread Replies Pill */}
            {message.threadReplyCount > 0 && onOpenThread ? (
              <Pressable onPress={() => onOpenThread(message)} style={styles.metaRow}>
                <AppSymbol name="bubble.left.and.bubble.right" size={12} color={mine ? theme.textOnBrand : theme.brandPrimary} />
                <AppText variant="micro" color={mine ? theme.textOnBrand : theme.brandPrimary}>
                  {`${message.threadReplyCount} thread repl${message.threadReplyCount === 1 ? 'y' : 'ies'}`}
                </AppText>
              </Pressable>
            ) : null}

            {/* Footer Metadata: Star, Pin, Edited, Time, Receipt Ticks, Retry */}
            <View style={styles.footerRow}>
              {message.isPinned ? <AppSymbol name="pin.fill" size={11} color={mutedColor} /> : null}
              {message.isStarred ? <AppSymbol name="star.fill" size={11} color={theme.warning} /> : null}
              {message.isEdited ? (
                <Pressable onPress={() => onOpenEditHistory(message)}>
                  <AppText variant="micro" color={mutedColor}>
                    Edited
                  </AppText>
                </Pressable>
              ) : null}
              <AppText variant="micro" color={mutedColor}>
                {formatMsgTime(message.createdAt)}
              </AppText>
              {mine ? (
                message.deliveryStatus === 'failed' ? (
                  <Pressable onPress={() => onRetryFailed?.(message)} style={styles.metaRow}>
                    <AppSymbol name="exclamationmark.circle.fill" size={13} color={theme.warning} />
                    <AppText variant="micro" color={theme.warning}>
                      Retry
                    </AppText>
                  </Pressable>
                ) : (
                  <Pressable onPress={() => isGroup && onOpenSeenBy(message)}>
                    <AppSymbol
                      name={
                        message.deliveryStatus === 'pending'
                          ? 'clock'
                          : message.deliveryStatus === 'sent'
                            ? 'checkmark'
                            : 'checkmark.circle.fill'
                      }
                      size={12}
                      color={
                        message.deliveryStatus === 'seen' || message.deliveryStatus === 'read'
                          ? '#A5F3FC'
                          : mutedColor
                      }
                    />
                  </Pressable>
                )
              ) : null}
            </View>
          </Pressable>
        </Animated.View>
      </GestureDetector>

      {/* Emoji Reactions Row — Tap opens Who Reacted Roster (with real avatars & toggle) */}
      {message.reactions.length > 0 ? (
        <View style={[styles.reactionsRow, mine ? styles.reactionsMine : styles.reactionsOther]}>
          {message.reactions.map((rx) => (
            <Pressable
              key={rx.emoji}
              accessibilityLabel={`View who reacted with ${rx.emoji} (${rx.count})`}
              onPress={() => {
                void impactLight();
                onOpenReactions(message);
              }}
              onLongPress={() => onToggleReaction(message, rx.emoji)}
              style={[
                styles.reactionPill,
                {
                  backgroundColor: rx.reactedByMe ? theme.bgBrandSoft : theme.bgSurface,
                  borderColor: rx.reactedByMe ? theme.brandPrimary : theme.border,
                },
              ]}
            >
              <AppText variant="micro" color={theme.textPrimary}>
                {`${rx.emoji} ${rx.count}`}
              </AppText>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  outerWrap: { marginBottom: 8 },
  flexShrink: { flexShrink: 1 },
  dateWrap: { alignItems: 'center', marginVertical: 10 },
  datePill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  systemWrap: { alignItems: 'center', marginVertical: 6, gap: 6 },
  systemPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: '88%',
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  rowMine: { justifyContent: 'flex-end' },
  rowOther: { justifyContent: 'flex-start' },
  bubbleAvatar: { marginBottom: 2 },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    gap: 6,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  italic: { fontStyle: 'italic' },
  replyBox: {
    borderLeftWidth: 3,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    gap: 2,
  },
  replyHeader: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  locationCard: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    width: 242,
  },
  mapPreview: { width: '100%', height: 148 },
  nativeMapPlaceholder: {
    width: '100%',
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  locationBody: { padding: 8, gap: 3 },
  livePill: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: Radius.full },
  pollCard: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: 7,
    minWidth: 220,
  },
  pollOption: {
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    position: 'relative',
  },
  pollBarFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
  },
  pollOptionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  pollFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 2,
  },
  linkPreview: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  linkImage: { width: '100%', height: 110 },
  linkBody: { padding: 8, gap: 2 },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 5,
    marginTop: 1,
  },
  reactionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 4,
  },
  reactionsMine: { justifyContent: 'flex-end', paddingRight: 4 },
  reactionsOther: { justifyContent: 'flex-start', paddingLeft: 38 },
  reactionPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
