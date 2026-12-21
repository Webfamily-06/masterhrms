import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Href, usePathname, useRouter } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { SpringPressable } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { showFloatingNotice } from '@/store/floating-dock-store';
import { usePeekGestureStore } from '@/store/peek-gesture-store';
import { concentricRadius, FontFamily, PeekGlassTokens, Radius } from '@/theme/tokens';
import { PEEK_LENS_SPRING } from '@/utils/gesture-tab-engine';
import { triggerPeekTaptic } from '@/utils/peek-taptic';

/**
 * Unified Sunlit White iOS 26 Liquid Glass Overlay hosting all PEEK gesture surfaces:
 * - #3 Floating Scroll-Rewind Return Pill above the capsule
 * - #6 3D Perspective White Glass Tab History Fan
 * - #7 Pull-to-Peek Live Preview Sheet + Cobalt-Crystal 50% Detent Hairline
 * - #8 Locked Split-Screen Inbox Reply Pane with Cross-Divider Drop Zone
 * - #2 Parkable Liquid Glass Quick Dispatch Composer (drag down to fold into Inbox pen badge)
 * - #1/#8 Tilted White-Framed Floating Drag Ghost Card
 */
export function PeekGestureOverlay() {
  const theme = useAppTheme();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const isDark = theme.mode === 'dark';

  // Store selectors
  const homeScrollY = usePeekGestureStore((s) => s.homeScrollY);
  const savedHomeScrollY = usePeekGestureStore((s) => s.savedHomeScrollY);
  const rewindHomeScroll = usePeekGestureStore((s) => s.rewindHomeScroll);

  const historyFanOpen = usePeekGestureStore((s) => s.historyFanOpen);
  const historyFanTab = usePeekGestureStore((s) => s.historyFanTab);
  const tabHistory = usePeekGestureStore((s) => s.tabHistory);
  const closeHistoryFan = usePeekGestureStore((s) => s.closeHistoryFan);

  const peekMode = usePeekGestureStore((s) => s.peekMode);
  const peekPullRatio = usePeekGestureStore((s) => s.peekPullRatio);
  const peekPassedDetent = usePeekGestureStore((s) => s.peekPassedDetent);
  const unreadItems = usePeekGestureStore((s) => s.unreadItems);
  const closePeek = usePeekGestureStore((s) => s.closePeek);

  const draftSheetOpen = usePeekGestureStore((s) => s.draftSheetOpen);
  const draftRecipient = usePeekGestureStore((s) => s.draftRecipient);
  const draftText = usePeekGestureStore((s) => s.draftText);
  const draftAttachments = usePeekGestureStore((s) => s.draftAttachments);
  const setDraftRecipient = usePeekGestureStore((s) => s.setDraftRecipient);
  const setDraftText = usePeekGestureStore((s) => s.setDraftText);
  const removeDraftAttachment = usePeekGestureStore((s) => s.removeDraftAttachment);
  const parkCurrentDraft = usePeekGestureStore((s) => s.parkCurrentDraft);
  const closeDraftComposer = usePeekGestureStore((s) => s.closeDraftComposer);
  const clearSentDraft = usePeekGestureStore((s) => s.clearSentDraft);

  const dragSession = usePeekGestureStore((s) => s.dragSession);
  const setSplitDropRect = usePeekGestureStore((s) => s.setSplitDropRect);

  const splitDropRef = useRef<React.ComponentRef<typeof View>>(null);
  const draftDragY = useSharedValue(0);

  const measureSplitDrop = useCallback(() => {
    if (peekMode !== 'split') {
      setSplitDropRect(null);
      return;
    }
    const node = splitDropRef.current as unknown as {
      measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
      getBoundingClientRect?: () => { left: number; top: number; width: number; height: number };
    } | null;
    if (!node) return;
    if (Platform.OS === 'web' && typeof node.getBoundingClientRect === 'function') {
      const r = node.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setSplitDropRect({ x: r.left, y: r.top, width: r.width, height: r.height });
      }
      return;
    }
    if (typeof node.measureInWindow === 'function') {
      node.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) {
          setSplitDropRect({ x, y, width, height });
        }
      });
    }
  }, [peekMode, setSplitDropRect]);

  useEffect(() => {
    if (peekMode !== 'split') {
      setSplitDropRect(null);
      return;
    }
    const timer = setTimeout(measureSplitDrop, 120);
    return () => clearTimeout(timer);
  }, [measureSplitDrop, peekMode, setSplitDropRect]);

  useEffect(() => {
    if (draftSheetOpen) {
      draftDragY.set(0);
    }
  }, [draftDragY, draftSheetOpen]);

  // #2 Drag-down composer onto Inbox to park into blue pen droplet badge
  const draftParkGesture = useMemo(() => {
    return Gesture.Pan()
      .enabled(draftSheetOpen)
      .activeOffsetY([10, 999])
      .runOnJS(true)
      .onUpdate((e) => {
        draftDragY.set(Math.max(0, e.translationY));
      })
      .onEnd((e) => {
        if (e.translationY > 84 || e.velocityY > 650) {
          draftDragY.set(withTiming(240, { duration: 180, easing: Easing.in(Easing.cubic) }));
          setTimeout(() => {
            parkCurrentDraft();
            showFloatingNotice({
              title: 'Draft Parked in Inbox',
              message: 'Tap the blue pen badge on Inbox anytime to restore.',
              tone: 'info',
            });
          }, 120);
          return;
        }
        draftDragY.set(withSpring(0, PEEK_LENS_SPRING));
      });
  }, [draftDragY, draftSheetOpen, parkCurrentDraft]);

  const draftSheetAnimStyle = useAnimatedStyle(() => {
    const dy = draftDragY.get();
    const shrink = Math.max(0.76, 1 - dy / 720);
    return {
      transform: [{ translateY: dy }, { scale: shrink }],
      opacity: Math.max(0.35, 1 - dy / 340),
    };
  });

  const handleSendDraft = useCallback(() => {
    const trimmed = draftText.trim();
    if (!trimmed && draftAttachments.length === 0) {
      showFloatingNotice({
        title: 'Write a Message First',
        message: 'Add a quick note or drop a card before sending.',
        tone: 'warning',
      });
      return;
    }
    triggerPeekTaptic('catch');
    const summary =
      trimmed.length > 0
        ? trimmed.slice(0, 56)
        : `Sent ${draftAttachments.length} attached card(s)`;
    clearSentDraft();
    if (peekMode === 'split') closePeek();
    showFloatingNotice({
      title: `Dispatched to ${draftRecipient}`,
      message: summary,
      tone: 'success',
    });
  }, [clearSentDraft, closePeek, draftAttachments.length, draftRecipient, draftText, peekMode]);

  const dockTopClearance = Math.max(insets.bottom, 12) + 82;
  const isHomeRoute = pathname === '/home' || pathname === '/(tabs)/home' || pathname === '/';
  const showRewindPill =
    isHomeRoute &&
    savedHomeScrollY > 24 &&
    homeScrollY <= 24 &&
    !historyFanOpen &&
    !draftSheetOpen &&
    peekMode === 'closed';

  const sheetBg = isDark ? PeekGlassTokens.sheetBgDark : PeekGlassTokens.sheetBgLight;
  const sheetBorder = isDark
    ? PeekGlassTokens.specularRimDark
    : PeekGlassTokens.specularRimLight;

  const webGlassSheetStyle =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(34px) saturate(210%)',
          WebkitBackdropFilter: 'blur(34px) saturate(210%)',
          boxShadow: isDark
            ? '0 22px 50px -12px rgba(0, 0, 0, 0.62), inset 0 1.5px 0 rgba(255, 255, 255, 0.16)'
            : '0 24px 52px -12px rgba(20, 18, 14, 0.22), 0 0 0 0.75px rgba(23, 21, 18, 0.08), inset 0 1.5px 0 #FFFFFF',
        } as object)
      : undefined;

  const fanCards = historyFanTab ? tabHistory[historyFanTab] || [] : [];
  const peekHeight =
    peekMode === 'split'
      ? Math.min(340, Math.round(windowHeight * 0.44))
      : Math.max(156, Math.min(360, Math.round(windowHeight * Math.max(0.24, peekPullRatio * 0.82))));

  const detentTopY = Math.round(windowHeight * 0.5);

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {/* #3 Floating Frosted White Liquid Glass Scroll-Rewind Return Pill */}
      {showRewindPill ? (
        <View
          pointerEvents="box-none"
          style={[styles.rewindPillHost, { bottom: dockTopClearance + 4 }]}
        >
          <SpringPressable
            testID="peek-scroll-rewind-pill"
            accessibilityRole="button"
            accessibilityLabel="Return to previous scroll position"
            onPress={rewindHomeScroll}
            style={[
              styles.rewindPill,
              {
                backgroundColor: sheetBg,
                borderColor: sheetBorder,
              },
              webGlassSheetStyle,
            ]}
          >
            <AppSymbol
              name="arrow.uturn.backward"
              size={14}
              color={PeekGlassTokens.cobalt}
              weight="semibold"
            />
            <AppText variant="captionSemiBold" color={theme.textPrimary}>
              Return to position
            </AppText>
          </SpringPressable>
        </View>
      ) : null}

      {/* #8 Luminous Cobalt-Crystal 50% Detent Hairline while pulling Inbox up */}
      {peekMode === 'dragging' ? (
        <View
          testID="peek-detent-hairline"
          pointerEvents="none"
          style={[
            styles.detentLineWrap,
            {
              top: detentTopY,
              opacity: peekPassedDetent ? 1 : 0.42,
            },
          ]}
        >
          <View
            style={[
              styles.detentLine,
              {
                backgroundColor: PeekGlassTokens.cobalt,
                height: peekPassedDetent ? 3 : 1.5,
              },
            ]}
          />
          <View
            style={[
              styles.detentTag,
              {
                backgroundColor: peekPassedDetent
                  ? PeekGlassTokens.cobalt
                  : sheetBg,
                borderColor: PeekGlassTokens.cobalt,
              },
            ]}
          >
            <AppText
              variant="micro"
              color={peekPassedDetent ? '#FFFFFF' : PeekGlassTokens.cobalt}
            >
              {peekPassedDetent ? 'Release to Lock Split-Screen' : 'Pull past line for Split-Screen'}
            </AppText>
          </View>
        </View>
      ) : null}

      {/* #7 Pull-to-Peek Live Preview Sheet & #8 Locked Split-Screen Inbox Pane */}
      {peekMode !== 'closed' ? (
        <View
          testID={peekMode === 'split' ? 'peek-split-sheet' : 'peek-preview-sheet'}
          style={[
            styles.peekSheet,
            {
              bottom: dockTopClearance,
              height: peekHeight,
              backgroundColor: sheetBg,
              borderColor: peekPassedDetent ? PeekGlassTokens.cobalt : sheetBorder,
            },
            webGlassSheetStyle,
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: theme.border }]} />
          <View style={[styles.sheetHeader, { borderBottomColor: theme.borderSubtle }]}>
            <View style={styles.sheetTitleRow}>
              <AppText variant="h3" color={theme.textPrimary}>
                {peekMode === 'split' ? 'Split Inbox' : 'Inbox Peek'}
              </AppText>
              <AppBadge
                label={peekMode === 'split' ? 'LOCKED SPLIT' : 'LIVE PREVIEW'}
                tone="info"
              />
            </View>
            <View style={styles.sheetHeaderActions}>
              {peekMode === 'split' ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Park split draft into Inbox"
                  onPress={() => {
                    parkCurrentDraft();
                    closePeek();
                    showFloatingNotice({
                      title: 'Draft Parked in Inbox',
                      message: 'Tap Inbox anytime to restore your draft.',
                      tone: 'info',
                    });
                  }}
                  style={styles.sheetMiniBtn}
                >
                  <AppSymbol name="pencil" size={14} color={PeekGlassTokens.cobalt} />
                </Pressable>
              ) : null}
              <Pressable
                testID="peek-close-btn"
                accessibilityRole="button"
                accessibilityLabel="Close Inbox peek"
                onPress={closePeek}
                style={styles.sheetMiniBtn}
              >
                <AppSymbol name="xmark" size={16} color={theme.textSecondary} weight="semibold" />
              </Pressable>
            </View>
          </View>

          {peekMode === 'split' ? (
            <ScrollView
              style={styles.sheetBody}
              contentContainerStyle={styles.splitContent}
              keyboardShouldPersistTaps="handled"
            >
              {/* Cross-Divider Drop Zone (#8) */}
              <View
                ref={splitDropRef}
                collapsable={false}
                onLayout={measureSplitDrop}
                testID="peek-split-drop-zone"
                style={[
                  styles.dropZone,
                  {
                    borderColor: dragSession?.overSplitDrop
                      ? PeekGlassTokens.cobalt
                      : draftAttachments.length > 0
                        ? PeekGlassTokens.cobalt
                        : theme.border,
                    backgroundColor: dragSession?.overSplitDrop
                      ? isDark
                        ? PeekGlassTokens.cobaltSoftDark
                        : PeekGlassTokens.cobaltSoftLight
                      : theme.bgSurfaceAlt,
                  },
                ]}
              >
                <AppSymbol
                  name={draftAttachments.length > 0 ? 'checkmark.circle' : 'paperclip'}
                  size={18}
                  color={PeekGlassTokens.cobalt}
                  filled={draftAttachments.length > 0}
                />
                <View style={styles.flex}>
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    {dragSession?.overSplitDrop
                      ? 'Release to Attach Card'
                      : draftAttachments.length > 0
                        ? `${draftAttachments.length} card${draftAttachments.length === 1 ? '' : 's'} attached across divider`
                        : 'Drag any card above across the divider here'}
                  </AppText>
                  <AppText variant="micro" color={theme.textMuted}>
                    Top workspace stays interactive while Split-Screen is locked.
                  </AppText>
                </View>
              </View>

              {draftAttachments.length > 0 ? (
                <View style={styles.attachChipsRow}>
                  {draftAttachments.map((att) => (
                    <View
                      key={att.id}
                      style={[
                        styles.attachChip,
                        { backgroundColor: theme.bgInfoSoft, borderColor: theme.border },
                      ]}
                    >
                      <AppSymbol name={att.symbol} size={13} color={theme.accentInfo} />
                      <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                        {att.title}
                      </AppText>
                      <Pressable
                        accessibilityLabel={`Remove ${att.title}`}
                        onPress={() => removeDraftAttachment(att.id)}
                        hitSlop={8}
                      >
                        <AppSymbol name="xmark" size={12} color={theme.textMuted} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : null}

              <View style={styles.splitInputRow}>
                <TextInput
                  testID="peek-split-reply-input"
                  value={draftText}
                  onChangeText={setDraftText}
                  placeholder="Write a quick dispatch or reply..."
                  placeholderTextColor={theme.textMuted as string}
                  style={[
                    styles.splitInput,
                    {
                      color: theme.textPrimary as string,
                      backgroundColor: theme.bgSurface as string,
                      borderColor: theme.border as string,
                    },
                  ]}
                />
                <SpringPressable
                  testID="peek-split-send-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Send split reply"
                  onPress={handleSendDraft}
                  style={[styles.sendPillBtn, { backgroundColor: PeekGlassTokens.cobalt }]}
                >
                  <AppSymbol name="paperplane" size={16} color="#FFFFFF" filled />
                </SpringPressable>
              </View>
            </ScrollView>
          ) : (
            <ScrollView style={styles.sheetBody} contentContainerStyle={styles.peekListContent}>
              {unreadItems.length === 0 ? (
                <View style={styles.peekEmptyRow}>
                  <AppSymbol name="checkmark.circle" size={18} color={theme.success} filled />
                  <AppText variant="caption" color={theme.textSecondary}>
                    All requests and inbox alerts are caught up.
                  </AppText>
                </View>
              ) : (
                unreadItems.slice(0, 4).map((item) => (
                  <View
                    key={item.id}
                    style={[
                      styles.peekRow,
                      {
                        backgroundColor: theme.bgSurface,
                        borderColor: theme.borderSubtle,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.unreadDot,
                        {
                          backgroundColor: item.unread
                            ? PeekGlassTokens.cobalt
                            : theme.border,
                        },
                      ]}
                    />
                    <View style={styles.flex}>
                      <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                        {item.title}
                      </AppText>
                      <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                        {item.subtitle}
                      </AppText>
                    </View>
                    <AppBadge label={item.status} tone={item.unread ? 'info' : 'neutral'} />
                  </View>
                ))
              )}
            </ScrollView>
          )}
        </View>
      ) : null}

      {/* #2 Parkable Liquid Glass Message / Dispatch Composer Sheet */}
      {draftSheetOpen ? (
        <View style={styles.modalLayer}>
          <Pressable
            accessibilityLabel="Dismiss draft sheet"
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: isDark ? 'rgba(6, 8, 14, 0.42)' : 'rgba(23, 21, 18, 0.16)' },
            ]}
            onPress={() => parkCurrentDraft()}
          />
          <GestureDetector gesture={draftParkGesture}>
            <Animated.View
              testID="peek-draft-composer"
              style={[
                styles.draftSheet,
                {
                  bottom: dockTopClearance,
                  backgroundColor: sheetBg,
                  borderColor: sheetBorder,
                },
                webGlassSheetStyle,
                draftSheetAnimStyle,
              ]}
            >
              <View style={[styles.grabber, { backgroundColor: theme.border }]} />
              <View style={[styles.sheetHeader, { borderBottomColor: theme.borderSubtle }]}>
                <View style={styles.sheetTitleRow}>
                  <AppText variant="h3" color={theme.textPrimary}>
                    Quick Dispatch
                  </AppText>
                  <AppBadge label="DRAG DOWN TO PARK" tone="info" />
                </View>
                <Pressable
                  testID="peek-draft-discard-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Discard draft"
                  onPress={() => closeDraftComposer(true)}
                  style={styles.sheetMiniBtn}
                >
                  <AppSymbol name="xmark" size={16} color={theme.textSecondary} weight="semibold" />
                </Pressable>
              </View>

              <View style={styles.draftForm}>
                <TextInput
                  testID="peek-draft-recipient-input"
                  value={draftRecipient}
                  onChangeText={setDraftRecipient}
                  placeholder="To: HR Team, Manager, or Department"
                  placeholderTextColor={theme.textMuted as string}
                  style={[
                    styles.draftField,
                    {
                      color: theme.textPrimary as string,
                      backgroundColor: theme.bgSurface as string,
                      borderColor: theme.border as string,
                    },
                  ]}
                />
                <TextInput
                  testID="peek-draft-body-input"
                  value={draftText}
                  onChangeText={setDraftText}
                  placeholder="Type a quick update, leave note, or approval remark..."
                  placeholderTextColor={theme.textMuted as string}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  style={[
                    styles.draftTextarea,
                    {
                      color: theme.textPrimary as string,
                      backgroundColor: theme.bgSurface as string,
                      borderColor: theme.border as string,
                    },
                  ]}
                />

                {draftAttachments.length > 0 ? (
                  <View style={styles.attachChipsRow}>
                    {draftAttachments.map((att) => (
                      <View
                        key={att.id}
                        style={[
                          styles.attachChip,
                          { backgroundColor: theme.bgInfoSoft, borderColor: theme.border },
                        ]}
                      >
                        <AppSymbol name={att.symbol} size={13} color={theme.accentInfo} />
                        <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                          {att.title}
                        </AppText>
                      </View>
                    ))}
                  </View>
                ) : null}

                <View style={styles.draftActions}>
                  <SpringPressable
                    testID="peek-park-draft-btn"
                    onPress={() => {
                      parkCurrentDraft();
                      showFloatingNotice({
                        title: 'Draft Parked in Inbox',
                        message: 'Blue pen droplet active on Inbox tab.',
                        tone: 'info',
                      });
                    }}
                    style={[
                      styles.parkBtn,
                      {
                        backgroundColor: isDark
                          ? PeekGlassTokens.cobaltSoftDark
                          : PeekGlassTokens.cobaltSoftLight,
                      },
                    ]}
                  >
                    <AppSymbol name="pencil" size={14} color={PeekGlassTokens.cobalt} weight="semibold" />
                    <AppText variant="captionSemiBold" color={PeekGlassTokens.cobalt}>
                      Park in Inbox
                    </AppText>
                  </SpringPressable>

                  <SpringPressable
                    testID="peek-send-draft-btn"
                    onPress={handleSendDraft}
                    style={[styles.primarySendBtn, { backgroundColor: PeekGlassTokens.cobalt }]}
                  >
                    <AppSymbol name="paperplane" size={14} color="#FFFFFF" filled />
                    <AppText variant="captionSemiBold" color="#FFFFFF">
                      Send Note
                    </AppText>
                  </SpringPressable>
                </View>
              </View>
            </Animated.View>
          </GestureDetector>
        </View>
      ) : null}

      {/* #6 3D Perspective White Liquid Glass Tab History Fan Deck */}
      {historyFanOpen ? (
        <View
          testID="peek-history-fan"
          style={[
            styles.fanOverlay,
            {
              backgroundColor: isDark
                ? 'rgba(10, 12, 18, 0.78)'
                : 'rgba(244, 242, 238, 0.80)',
              paddingTop: Math.max(insets.top, 18) + 18,
              paddingBottom: dockTopClearance + 14,
            },
            Platform.OS === 'web'
              ? ({
                  backdropFilter: 'blur(14px)',
                  WebkitBackdropFilter: 'blur(14px)',
                } as object)
              : undefined,
          ]}
        >
          <Pressable
            accessibilityLabel="Close history fan"
            style={StyleSheet.absoluteFill}
            onPress={closeHistoryFan}
          />
          <View
            style={[
              styles.fanHeaderRow,
              {
                backgroundColor: sheetBg,
                borderColor: sheetBorder,
              },
              webGlassSheetStyle,
            ]}
          >
            <View style={styles.flex}>
              <AppText variant="h2" color={theme.textPrimary}>
                Tab History
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                Tap any glass card to jump straight back
              </AppText>
            </View>
            <Pressable
              testID="peek-history-close-btn"
              accessibilityRole="button"
              accessibilityLabel="Close tab history fan"
              onPress={closeHistoryFan}
              style={[
                styles.fanClosePill,
                { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
              ]}
            >
              <AppSymbol name="xmark" size={16} color={theme.textPrimary} weight="semibold" />
            </Pressable>
          </View>

          <View style={styles.fanDeck}>
            {fanCards.map((card, idx) => {
              const total = fanCards.length;
              const depthOffset = (total - 1 - idx) * 14;
              const scale = reducedMotion ? 1 : 1 - (total - 1 - idx) * 0.035;
              return (
                <SpringPressable
                  key={`${card.id}-${idx}`}
                  testID={`peek-fan-card-${idx}`}
                  onPress={() => {
                    triggerPeekTaptic('tap');
                    closeHistoryFan();
                    router.push(card.route as Href);
                  }}
                  style={[
                    styles.fanCard,
                    {
                      backgroundColor: sheetBg,
                      borderColor: sheetBorder,
                      transform: [{ translateY: -depthOffset * 0.35 }, { scale }],
                    },
                    webGlassSheetStyle,
                  ]}
                >
                  <View style={[styles.fanCardHead, { borderBottomColor: theme.borderSubtle }]}>
                    <View style={styles.fanCardTitleRow}>
                      <View
                        style={[
                          styles.fanCardIcon,
                          {
                            backgroundColor: isDark
                              ? PeekGlassTokens.cobaltSoftDark
                              : PeekGlassTokens.cobaltSoftLight,
                          },
                        ]}
                      >
                        <AppSymbol
                          name={card.symbol}
                          size={17}
                          color={PeekGlassTokens.cobalt}
                          weight="semibold"
                        />
                      </View>
                      <View style={styles.flex}>
                        <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={1}>
                          {card.title}
                        </AppText>
                        <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                          {card.subtitle}
                        </AppText>
                      </View>
                    </View>
                    <AppBadge label={card.badge} tone="info" />
                  </View>
                </SpringPressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* #1 / #8 Floating Tilted White-Framed Ghost Card while dragging */}
      {dragSession ? (
        <View
          testID="peek-drag-ghost"
          pointerEvents="none"
          style={[
            styles.ghostCard,
            {
              left: Math.max(12, Math.min(windowWidth - 196, dragSession.x - 92)),
              top: Math.max(40, dragSession.y - 76),
              backgroundColor: theme.bgSurface,
              borderColor:
                dragSession.overSaved || dragSession.overSplitDrop
                  ? PeekGlassTokens.cobalt
                  : '#FFFFFF',
            },
          ]}
        >
          <View style={styles.ghostRow}>
            <View
              style={[
                styles.ghostIcon,
                {
                  backgroundColor: isDark
                    ? PeekGlassTokens.cobaltSoftDark
                    : PeekGlassTokens.cobaltSoftLight,
                },
              ]}
            >
              <AppSymbol
                name={dragSession.item.symbol}
                size={16}
                color={PeekGlassTokens.cobalt}
                weight="semibold"
              />
            </View>
            <View style={styles.flex}>
              <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                {dragSession.item.title}
              </AppText>
              <AppText variant="micro" color={PeekGlassTokens.cobalt} numberOfLines={1}>
                {dragSession.overSplitDrop
                  ? 'Drop into Split Draft'
                  : dragSession.overSaved
                    ? 'Release to Save'
                    : 'Drag to Saved tab'}
              </AppText>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  rewindPillHost: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 52,
  },
  rewindPill: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#0E121E',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 6,
  },
  detentLineWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 54,
  },
  detentLine: {
    width: '100%',
    borderRadius: 999,
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.7,
    shadowRadius: 12,
  },
  detentTag: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  peekSheet: {
    position: 'absolute',
    left: 12,
    right: 12,
    borderRadius: 28,
    borderCurve: 'continuous',
    borderWidth: 1,
    overflow: 'hidden',
    zIndex: 50,
    shadowColor: '#14120E',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.22,
    shadowRadius: 30,
    elevation: 12,
  },
  grabber: {
    width: 38,
    height: 4,
    borderRadius: 999,
    alignSelf: 'center',
    marginTop: 9,
    marginBottom: 4,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  sheetHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sheetMiniBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: {
    flex: 1,
  },
  peekListContent: {
    padding: 12,
    gap: 8,
  },
  peekEmptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 16,
    paddingHorizontal: 8,
  },
  peekRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: concentricRadius(28, 12),
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  splitContent: {
    padding: 14,
    gap: 10,
  },
  dropZone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  attachChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  attachChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: '100%',
  },
  splitInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  splitInput: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: FontFamily.regular,
    fontSize: 16,
  },
  sendPillBtn: {
    width: 44,
    height: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 53,
  },
  draftSheet: {
    position: 'absolute',
    left: 12,
    right: 12,
    borderRadius: 28,
    borderCurve: 'continuous',
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#14120E',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.24,
    shadowRadius: 32,
    elevation: 14,
  },
  draftForm: {
    padding: 14,
    gap: 10,
  },
  draftField: {
    minHeight: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: FontFamily.medium,
    fontSize: 16,
  },
  draftTextarea: {
    minHeight: 88,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FontFamily.regular,
    fontSize: 16,
  },
  draftActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 2,
  },
  parkBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primarySendBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  fanOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 54,
    paddingHorizontal: 16,
    justifyContent: 'space-between',
  },
  fanHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: 1,
    zIndex: 2,
  },
  fanClosePill: {
    width: 44,
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fanDeck: {
    flex: 1,
    justifyContent: 'center',
    gap: 12,
    zIndex: 2,
  },
  fanCard: {
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#14120E',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.18,
    shadowRadius: 26,
    elevation: 10,
  },
  fanCardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 12,
  },
  fanCardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  fanCardIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostCard: {
    position: 'absolute',
    width: 184,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 2,
    zIndex: 99,
    transform: [{ rotate: '-5deg' }],
    shadowColor: '#14120E',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.34,
    shadowRadius: 24,
    elevation: 16,
  },
  ghostRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ghostIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
