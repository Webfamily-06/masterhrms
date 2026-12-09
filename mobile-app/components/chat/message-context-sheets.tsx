import React, { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { EmptyState } from '@/components/ui/state-view';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';
import type { ChatMessage } from '@/types/chat';

const RECENT_EMOJIS_KEY = 'mhrms_chat_recent_emojis_v1';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

const EMOJI_GROUPS: ReadonlyArray<{ title: string; emojis: string[] }> = [
  {
    title: 'Smileys',
    emojis: ['😀', '😃', '😄', '😁', '😆', '😂', '🤣', '😊', '😍', '🥰', '😎', '🤔', '😮', '😢', '😭', '😡', '🤯', '🥳', '😇', '🤗', '😴', '🤒'],
  },
  {
    title: 'Gestures',
    emojis: ['👍', '👎', '👏', '🙌', '🤝', '🙏', '💪', '✌️', '👌', '🫡', '🫶', '✋', '👋', '🤞'],
  },
  {
    title: 'Work & Office',
    emojis: ['❤️', '🔥', '✅', '⚡', '🎉', '🚀', '📌', '📎', '📅', '💡', '📊', '🏆', '☕', '💼', '📝', '💻', '📱', '⏰'],
  },
  {
    title: 'Nature & Food',
    emojis: ['🌟', '🌈', '☀️', '🌸', '🍕', '🍔', '🍰', '🥗', '🥤', '🍎', '🎂', '🍩'],
  },
];

const WEB_FIXED_OVERLAY =
  Platform.OS === 'web' ? ({ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 } as const) : null;

// ── 1. Emoji Picker (Supports Inline Composer Tray + Full-Screen Overlay) ───

export function ChatEmojiPicker({
  visible,
  inline = false,
  onSelect,
  onClose,
}: {
  visible: boolean;
  inline?: boolean;
  onSelect: (emoji: string) => void;
  onClose: () => void;
}) {
  const theme = useAppTheme();
  const [recents, setRecents] = useState<string[]>(QUICK_REACTIONS);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!visible) return;
    void AsyncStorage.getItem(RECENT_EMOJIS_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) setRecents(parsed);
      })
      .catch(() => {});
  }, [visible]);

  if (!visible) return null;

  const pick = (emoji: string) => {
    const next = [emoji, ...recents.filter((e) => e !== emoji)].slice(0, 12);
    setRecents(next);
    void AsyncStorage.setItem(RECENT_EMOJIS_KEY, JSON.stringify(next)).catch(() => {});
    onSelect(emoji);
  };

  const q = search.trim().toLowerCase();
  const groups = q
    ? EMOJI_GROUPS.filter((g) => g.title.toLowerCase().includes(q) || g.emojis.some((e) => e.includes(q)))
    : [{ title: 'Recent', emojis: recents }, ...EMOJI_GROUPS];

  const innerContent = (
    <>
      <View style={styles.sheetHeader}>
        <AppText variant="cardTitle">Emoji</AppText>
        <Pressable onPress={onClose} accessibilityLabel="Close emoji picker">
          <AppSymbol name="xmark.circle.fill" size={20} color={theme.textMuted} />
        </Pressable>
      </View>
      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Filter category (Smileys, Gestures, Work)..."
        placeholderTextColor={theme.textMuted}
        style={[
          styles.searchInput,
          { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border },
        ]}
      />
      <ScrollView
        style={inline ? styles.inlineScroll : styles.sheetScroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {groups.map((g) => (
          <View key={g.title} style={styles.emojiGroup}>
            <AppText variant="micro" color={theme.textMuted}>
              {g.title.toUpperCase()}
            </AppText>
            <View style={styles.emojiGrid}>
              {g.emojis.map((em) => (
                <Pressable
                  key={`${g.title}-${em}`}
                  onPress={() => pick(em)}
                  style={({ pressed }) => [
                    styles.emojiCell,
                    { backgroundColor: pressed ? theme.bgSurfaceAlt : 'transparent' },
                  ]}
                >
                  <AppText variant="heading" style={styles.emojiChar}>
                    {em}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </>
  );

  if (inline) {
    return (
      <View style={[styles.inlineTray, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
        {innerContent}
      </View>
    );
  }

  return (
    <View style={[styles.sheetOverlay, WEB_FIXED_OVERLAY, { backgroundColor: 'rgba(0,0,0,0.42)' }]}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheetCard, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
        {innerContent}
      </View>
    </View>
  );
}

// ── 2. Message Long-Press / Right-Click / Quick-Menu Action Sheet ───────────

export function MessageActionSheet({
  message,
  canEdit,
  canDeleteEveryone,
  onClose,
  onReact,
  onOpenFullEmoji,
  onReply,
  onCopy,
  onEdit,
  onToggleStar,
  onTogglePin,
  onOpenThread,
  onForward,
  onDeleteMe,
  onDeleteEveryone,
}: {
  message: ChatMessage | null;
  canEdit: boolean;
  canDeleteEveryone: boolean;
  onClose: () => void;
  onReact: (emoji: string) => void;
  onOpenFullEmoji: () => void;
  onReply: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onToggleStar: () => void;
  onTogglePin: () => void;
  onOpenThread: () => void;
  onForward: () => void;
  onDeleteMe: () => void;
  onDeleteEveryone: () => void;
}) {
  const theme = useAppTheme();
  if (!message) return null;

  const myReactions = message.reactions.filter((r) => r.reactedByMe);
  const myReactionSet = new Set(myReactions.map((r) => r.emoji));

  const actions: Array<{ label: string; icon: AppSymbolName; danger?: boolean; onPress: () => void }> = [
    { label: 'Reply', icon: 'arrowshape.turn.up.left', onPress: onReply },
    ...(message.content ? [{ label: 'Copy Text', icon: 'doc.on.doc' as AppSymbolName, onPress: onCopy }] : []),
    ...(canEdit ? [{ label: 'Edit Message', icon: 'pencil' as AppSymbolName, onPress: onEdit }] : []),
    {
      label: message.isStarred ? 'Unstar' : 'Star Message',
      icon: message.isStarred ? 'star.slash' : 'star',
      onPress: onToggleStar,
    },
    { label: message.isPinned ? 'Unpin' : 'Pin Message', icon: 'pin', onPress: onTogglePin },
    { label: 'Thread Replies', icon: 'bubble.left.and.bubble.right', onPress: onOpenThread },
    { label: 'Forward', icon: 'arrowshape.turn.up.right', onPress: onForward },
    { label: 'Delete for Me', icon: 'trash', danger: true, onPress: onDeleteMe },
    ...(canDeleteEveryone
      ? [{ label: 'Delete for Everyone', icon: 'trash.fill' as AppSymbolName, danger: true, onPress: onDeleteEveryone }]
      : []),
  ];

  return (
    <View style={[styles.sheetOverlay, WEB_FIXED_OVERLAY, { backgroundColor: 'rgba(0,0,0,0.45)' }]}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheetCard, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
        <View style={styles.quickReactBar}>
          {QUICK_REACTIONS.map((em) => {
            const isMine = myReactionSet.has(em);
            return (
              <Pressable
                key={em}
                accessibilityLabel={isMine ? `Remove ${em} reaction` : `React with ${em}`}
                onPress={() => onReact(em)}
                style={[
                  styles.quickReactBtn,
                  {
                    backgroundColor: isMine ? theme.bgBrandSoft : theme.bgCanvas,
                    borderWidth: isMine ? 1.5 : StyleSheet.hairlineWidth,
                    borderColor: isMine ? theme.brandPrimary : theme.border,
                  },
                ]}
              >
                <AppText variant="heading" style={styles.emojiChar}>
                  {em}
                </AppText>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityLabel="More emojis"
            onPress={onOpenFullEmoji}
            style={[
              styles.quickReactBtn,
              {
                backgroundColor: theme.bgCanvas,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: theme.border,
              },
            ]}
          >
            <AppSymbol name="plus" size={18} color={theme.textPrimary} />
          </Pressable>
        </View>

        {myReactions.length > 0 ? (
          <View style={styles.reactionHintRow}>
            <AppText variant="micro" color={theme.textMuted} style={styles.flex}>
              Tap highlighted emoji to remove, or pick another to change
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove my reaction"
              onPress={() => onReact(myReactions[0].emoji)}
              style={[styles.removeReactionPill, { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border }]}
            >
              <AppSymbol name="xmark" size={11} color={theme.danger} />
              <AppText variant="micro" color={theme.danger}>
                Remove
              </AppText>
            </Pressable>
          </View>
        ) : null}

        <View style={[styles.actionList, { borderColor: theme.border }]}>
          {actions.map((act, idx) => (
            <Pressable
              key={act.label}
              onPress={act.onPress}
              style={({ pressed }) => [
                styles.actionRow,
                {
                  backgroundColor: pressed ? theme.bgSurfaceAlt : 'transparent',
                  borderBottomWidth: idx < actions.length - 1 ? StyleSheet.hairlineWidth : 0,
                  borderBottomColor: theme.border,
                },
              ]}
            >
              <AppSymbol name={act.icon} size={18} color={act.danger ? theme.danger : theme.textPrimary} />
              <AppText variant="body" color={act.danger ? theme.danger : theme.textPrimary}>
                {act.label}
              </AppText>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

// ── 3. Avatar-Complete Rosters (Who Reacted, Group Seen-By, Edit History) ───

export function MessageRosterSheet({
  mode,
  message,
  currentUserId,
  onToggleReaction,
  onChangeReaction,
  onClose,
}: {
  mode: 'reactions' | 'seenBy' | 'editHistory' | null;
  message: ChatMessage | null;
  currentUserId?: string | null;
  onToggleReaction?: (emoji: string) => void;
  onChangeReaction?: (emoji: string) => void;
  onClose: () => void;
}) {
  const theme = useAppTheme();
  const [selectedEmoji, setSelectedEmoji] = useState<string>('ALL');

  useEffect(() => {
    setSelectedEmoji('ALL');
  }, [message?.id, mode]);

  if (!mode || !message) return null;

  const totalReactions = message.reactions.reduce((acc, g) => acc + g.count, 0);
  const title =
    mode === 'reactions'
      ? `Reactions (${totalReactions})`
      : mode === 'seenBy'
        ? `Seen By (${message.seenBy.length})`
        : 'Edit History';

  const visibleGroups =
    selectedEmoji === 'ALL'
      ? message.reactions
      : message.reactions.filter((g) => g.emoji === selectedEmoji);
  const myReactionSet = new Set(message.reactions.filter((r) => r.reactedByMe).map((r) => r.emoji));

  return (
    <View style={[styles.sheetOverlay, WEB_FIXED_OVERLAY, { backgroundColor: 'rgba(0,0,0,0.45)' }]}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheetCard, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
        <View style={styles.sheetHeader}>
          <AppText variant="cardTitle">{title}</AppText>
          <Pressable onPress={onClose} accessibilityLabel="Close roster">
            <AppSymbol name="xmark.circle.fill" size={22} color={theme.textMuted} />
          </Pressable>
        </View>

        {mode === 'reactions' && (onChangeReaction || onToggleReaction) ? (
          <View style={styles.quickReactBar}>
            {QUICK_REACTIONS.map((em) => {
              const isMine = myReactionSet.has(em);
              return (
                <Pressable
                  key={`roster-quick-${em}`}
                  accessibilityLabel={isMine ? `Remove ${em} reaction` : `Change reaction to ${em}`}
                  onPress={() => {
                    if (isMine) {
                      onToggleReaction?.(em);
                    } else if (onChangeReaction) {
                      onChangeReaction(em);
                    } else {
                      onToggleReaction?.(em);
                    }
                  }}
                  style={[
                    styles.quickReactBtn,
                    {
                      backgroundColor: isMine ? theme.bgBrandSoft : theme.bgCanvas,
                      borderWidth: isMine ? 1.5 : StyleSheet.hairlineWidth,
                      borderColor: isMine ? theme.brandPrimary : theme.border,
                    },
                  ]}
                >
                  <AppText variant="heading" style={styles.emojiChar}>
                    {em}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {mode === 'reactions' && message.reactions.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterTabs}>
            <Pressable
              onPress={() => setSelectedEmoji('ALL')}
              style={[
                styles.filterTab,
                {
                  backgroundColor: selectedEmoji === 'ALL' ? theme.brandPrimary : theme.bgCanvas,
                  borderColor: selectedEmoji === 'ALL' ? theme.brandPrimary : theme.border,
                },
              ]}
            >
              <AppText variant="micro" color={selectedEmoji === 'ALL' ? theme.textOnBrand : theme.textSecondary}>
                {`All (${totalReactions})`}
              </AppText>
            </Pressable>
            {message.reactions.map((g) => (
              <Pressable
                key={g.emoji}
                onPress={() => setSelectedEmoji(g.emoji)}
                style={[
                  styles.filterTab,
                  {
                    backgroundColor: selectedEmoji === g.emoji ? theme.brandPrimary : theme.bgCanvas,
                    borderColor: selectedEmoji === g.emoji ? theme.brandPrimary : theme.border,
                  },
                ]}
              >
                <AppText variant="micro" color={selectedEmoji === g.emoji ? theme.textOnBrand : theme.textPrimary}>
                  {`${g.emoji} ${g.count}`}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <ScrollView style={styles.sheetScroll}>
          {mode === 'reactions' ? (
            visibleGroups.length === 0 ? (
              <EmptyState
                compact
                illustration="likes"
                title="No Reactions Yet"
                message="Pick an emoji above to react to this message."
              />
            ) : (
              visibleGroups.flatMap((g) =>
                g.users.map((u, idx) => {
                  const isCurrentUserRow = Boolean(
                    (currentUserId && u.userId === currentUserId) ||
                      (g.reactedByMe && !currentUserId)
                  );
                  return (
                    <View
                      key={`${g.emoji}-${u.userId}-${idx}`}
                      style={[styles.rosterRow, { borderBottomColor: theme.border }]}
                    >
                      <UserAvatar name={u.name} avatarUrl={u.avatarUrl} size={38} />
                      <View style={styles.flex}>
                        <AppText variant="body">{isCurrentUserRow ? `${u.name} (You)` : u.name}</AppText>
                        {isCurrentUserRow && onToggleReaction ? (
                          <AppText variant="micro" color={theme.textMuted}>
                            Tap Remove or choose another emoji above
                          </AppText>
                        ) : null}
                      </View>
                      {isCurrentUserRow && onToggleReaction ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Remove ${g.emoji} reaction`}
                          onPress={() => onToggleReaction(g.emoji)}
                          style={[
                            styles.removeReactionPill,
                            { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border },
                          ]}
                        >
                          <AppText variant="micro" color={theme.danger}>
                            Remove
                          </AppText>
                        </Pressable>
                      ) : null}
                      <AppText variant="heading">{g.emoji}</AppText>
                    </View>
                  );
                })
              )
            )
          ) : mode === 'seenBy' ? (
            message.seenBy.length === 0 ? (
              <EmptyState
                compact
                illustration="chat"
                title="No Read Receipts Yet"
                message="Colleagues who view this message will appear here."
              />
            ) : (
              message.seenBy.map((s) => (
                <View key={s.userId} style={[styles.rosterRow, { borderBottomColor: theme.border }]}>
                  <UserAvatar name={s.name} avatarUrl={s.avatarUrl} size={36} />
                  <View style={styles.flex}>
                    <AppText variant="body">{s.name}</AppText>
                    {s.readAt ? (
                      <AppText variant="micro" color={theme.textMuted}>
                        {new Date(s.readAt).toLocaleString()}
                      </AppText>
                    ) : null}
                  </View>
                </View>
              ))
            )
          ) : message.editHistory.length === 0 ? (
            <EmptyState
              compact
              illustration="versions"
              title="No Previous Versions"
              message="No earlier edits have been recorded for this message."
            />
          ) : (
            message.editHistory.map((h, i) => (
              <View key={i} style={[styles.historyRow, { borderBottomColor: theme.border }]}>
                <AppText variant="body">{h.content}</AppText>
                <AppText variant="micro" color={theme.textMuted}>
                  {new Date(h.editedAt).toLocaleString()}
                </AppText>
              </View>
            ))
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sheetOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
    zIndex: 999,
  },
  backdrop: { flex: 1 },
  sheetCard: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderCurve: 'continuous',
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: 16,
    paddingBottom: 28,
    gap: 12,
    maxHeight: '76%',
  },
  inlineTray: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: 8,
    maxHeight: 270,
  },
  inlineScroll: { maxHeight: 175 },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  searchInput: {
    height: 38,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  sheetScroll: { maxHeight: 320 },
  emojiGroup: { gap: 6, marginBottom: 12 },
  emojiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  emojiCell: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiChar: { fontSize: 22, lineHeight: 26 },
  quickReactBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  quickReactBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactionHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  removeReactionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionList: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  filterTabs: { gap: 8, paddingBottom: 4 },
  filterTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rosterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  historyRow: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  emptyPad: { paddingVertical: 20, textAlign: 'center' },
});
