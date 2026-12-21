import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getTabsForWorkspaceMode,
  orderTabsByCustomOrder,
  type WorkspaceTabSpec,
} from '@/components/navigation/workspace-tabs';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { FolderFileIcon } from '@/components/ui/file-type-icon';
import {
  canUseNativeLiquidGlass,
  LiquidGlassContainer,
  LiquidGlassSurface,
  useReduceTransparency,
} from '@/components/ui/liquid-glass';
import { IOS26_MOTION, useScrollMotionStore } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppStore } from '@/store/app-store';
import { useChatStore } from '@/store/chat-store';
import { showFloatingNotice } from '@/store/floating-dock-store';
import {
  type PeekPrimaryTabName,
  usePeekGestureStore,
} from '@/store/peek-gesture-store';
import { PeekGlassTokens } from '@/theme/tokens';
import { canUseChatWorkspace } from '@/types/chat';
import {
  computeLensSquashStretch,
  PEEK_LENS_SPRING,
} from '@/utils/gesture-tab-engine';
import { triggerPeekTaptic } from '@/utils/peek-taptic';
import { canAccessEssModule, canAccessHrModule, isCoreModuleEnabled } from '@/utils/permissions';
import { isHrUser } from '@/utils/roles';

interface QuickActionTile {
  key: string;
  label: string;
  symbol: AppSymbolName;
  route: string;
  accent?: boolean;
  badge?: number;
}

const CLOSED_HEIGHT = 62;
const OPEN_HEIGHT = 292;
const FAB_SIZE = 48;
const DOCK_GAP = 8;
const DOCK_MARGIN_X = 12;
const PILL_PADDING = 5;
const LENS_HEIGHT = CLOSED_HEIGHT - PILL_PADDING * 2; // 52pt concentric pill lozenge

interface LiquidGlassTabBarProps {
  state: {
    index: number;
    routes: ReadonlyArray<{ key: string; name: string }>;
  };
  navigateToTab?: (routeKey: string) => void;
}

interface PeekTabSlotProps {
  tab: WorkspaceTabSpec;
  slotIndex: number;
  totalSlots: number;
  slotWidth: number;
  windowHeight: number;
  isFocused: boolean;
  isSplitLit: boolean;
  isReorderingThis: boolean;
  isSavedHot: boolean;
  isSavedFlashing: boolean;
  hasParkedDraft: boolean;
  unreadCount: number;
  activeColor: string;
  idleColor: string;
  isDark: boolean;
  menuOpen: boolean;
  onTapTab: (tab: WorkspaceTabSpec) => void;
  onMeasureSavedTab?: (rect: { x: number; y: number; width: number; height: number }) => void;
}

function PeekTabSlot({
  tab,
  slotIndex,
  totalSlots,
  slotWidth,
  windowHeight,
  isFocused,
  isSplitLit,
  isReorderingThis,
  isSavedHot,
  isSavedFlashing,
  hasParkedDraft,
  unreadCount,
  activeColor,
  idleColor,
  isDark,
  menuOpen,
  onTapTab,
  onMeasureSavedTab,
}: PeekTabSlotProps) {
  const slotRef = useRef<React.ComponentRef<typeof View>>(null);
  const setReorderingTab = usePeekGestureStore((s) => s.setReorderingTab);
  const moveTabToSlot = usePeekGestureStore((s) => s.moveTabToSlot);
  const startInboxPeek = usePeekGestureStore((s) => s.startInboxPeek);
  const updateInboxPeek = usePeekGestureStore((s) => s.updateInboxPeek);
  const releaseInboxPeek = usePeekGestureStore((s) => s.releaseInboxPeek);
  const openHistoryFan = usePeekGestureStore((s) => s.openHistoryFan);
  const peekMode = usePeekGestureStore((s) => s.peekMode);

  const liftOffsetY = useSharedValue(0);
  const liftOffsetX = useSharedValue(0);
  const liftScale = useSharedValue(1);
  const reorderOriginSlotRef = useRef(slotIndex);
  const reorderCurrentSlotRef = useRef(slotIndex);

  const measureSelf = useCallback(() => {
    if (tab.name !== 'saved' || !onMeasureSavedTab) return;
    const node = slotRef.current as unknown as {
      measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
      getBoundingClientRect?: () => { left: number; top: number; width: number; height: number };
    } | null;
    if (!node) return;
    if (Platform.OS === 'web' && typeof node.getBoundingClientRect === 'function') {
      const r = node.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        onMeasureSavedTab({ x: r.left, y: r.top, width: r.width, height: r.height });
      }
      return;
    }
    if (typeof node.measureInWindow === 'function') {
      node.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) {
          onMeasureSavedTab({ x, y, width, height });
        }
      });
    }
  }, [onMeasureSavedTab, tab.name]);

  useEffect(() => {
    if (tab.name !== 'saved') return;
    const id = setTimeout(measureSelf, 80);
    return () => clearTimeout(id);
  }, [measureSelf, slotIndex, slotWidth, tab.name]);

  // #5 Hold to Reorder (320ms long-press lifts pearl-crystal droplet & spring-parts neighbors)
  const reorderGesture = useMemo(() => {
    return Gesture.Pan()
      .enabled(!menuOpen)
      .activateAfterLongPress(320)
      .runOnJS(true)
      .onStart(() => {
        reorderOriginSlotRef.current = slotIndex;
        reorderCurrentSlotRef.current = slotIndex;
        setReorderingTab(tab.name);
        triggerPeekTaptic('tap');
        liftOffsetY.set(withSpring(-18, PEEK_LENS_SPRING));
        liftScale.set(withSpring(1.15, PEEK_LENS_SPRING));
      })
      .onUpdate((e) => {
        const slotDelta = Math.round(e.translationX / Math.max(44, slotWidth));
        const targetSlot = Math.max(
          0,
          Math.min(totalSlots - 1, reorderOriginSlotRef.current + slotDelta)
        );
        const residualX = e.translationX - (targetSlot - reorderOriginSlotRef.current) * slotWidth;
        liftOffsetX.set(residualX * 0.45);
        if (targetSlot !== reorderCurrentSlotRef.current) {
          reorderCurrentSlotRef.current = targetSlot;
          moveTabToSlot(tab.name, targetSlot);
        }
      })
      .onEnd(() => {
        if (reorderCurrentSlotRef.current !== reorderOriginSlotRef.current) {
          showFloatingNotice({
            title: 'Tab Bar Updated',
            message: `${tab.label} moved to position ${reorderCurrentSlotRef.current + 1}.`,
            tone: 'info',
          });
        }
      })
      .onFinalize(() => {
        setReorderingTab(null);
        liftOffsetY.set(withSpring(0, PEEK_LENS_SPRING));
        liftOffsetX.set(withSpring(0, PEEK_LENS_SPRING));
        liftScale.set(withSpring(1, PEEK_LENS_SPRING));
      });
  }, [
    liftOffsetX,
    liftOffsetY,
    liftScale,
    menuOpen,
    moveTabToSlot,
    setReorderingTab,
    slotIndex,
    slotWidth,
    tab.label,
    tab.name,
    totalSlots,
  ]);

  // #6 Tab History Fan (pull up on active tab) & #7 Pull to Peek / #8 Split-Screen Lock (pull up on Inbox)
  const pullUpGesture = useMemo(() => {
    const isInboxPullTarget = tab.name === 'requests' && !isFocused && peekMode !== 'split';
    const isHistoryPullTarget = isFocused;
    return Gesture.Pan()
      .enabled(!menuOpen && (isInboxPullTarget || isHistoryPullTarget))
      .activeOffsetY([-14, 999])
      .failOffsetX([-24, 24])
      .runOnJS(true)
      .onStart(() => {
        if (isInboxPullTarget) {
          startInboxPeek();
        }
      })
      .onUpdate((e) => {
        if (!isInboxPullTarget) return;
        const pullPx = Math.max(0, -e.translationY);
        const ratio = pullPx / Math.max(520, windowHeight);
        updateInboxPeek(ratio);
      })
      .onEnd((e) => {
        const pullPx = Math.max(0, -e.translationY);
        const ratio = pullPx / Math.max(520, windowHeight);
        if (isInboxPullTarget) {
          const outcome = releaseInboxPeek(ratio);
          if (outcome === 'split') {
            showFloatingNotice({
              title: 'Split-Screen Locked',
              message: 'Drag any card into the Inbox draft below.',
              tone: 'info',
            });
          }
          return;
        }
        if (isHistoryPullTarget && ratio > 0.1) {
          openHistoryFan(tab.name);
        }
      })
      .onFinalize((e) => {
        if (isInboxPullTarget && usePeekGestureStore.getState().peekMode === 'dragging') {
          const pullPx = Math.max(0, -e.translationY);
          releaseInboxPeek(pullPx / Math.max(520, windowHeight));
        }
      });
  }, [
    isFocused,
    menuOpen,
    openHistoryFan,
    peekMode,
    releaseInboxPeek,
    startInboxPeek,
    tab.name,
    updateInboxPeek,
    windowHeight,
  ]);

  const combinedGesture = useMemo(
    () => Gesture.Race(reorderGesture, pullUpGesture),
    [pullUpGesture, reorderGesture]
  );

  const slotAnimStyle = useAnimatedStyle(() => {
    const catchScale = isSavedHot || isSavedFlashing ? 1.14 : 1;
    return {
      transform: [
        { translateX: liftOffsetX.get() },
        { translateY: liftOffsetY.get() },
        { scale: liftScale.get() * catchScale },
      ],
      zIndex: isReorderingThis ? 20 : 4,
    };
  }, [isReorderingThis, isSavedFlashing, isSavedHot]);

  const isHighlighted = isFocused || isSplitLit || isSavedHot || isSavedFlashing || isReorderingThis;
  const symbolName: AppSymbolName =
    tab.name === 'saved' && isSavedFlashing ? 'checkmark' : tab.symbol;

  return (
    <GestureDetector gesture={combinedGesture}>
      <Animated.View
        ref={slotRef}
        collapsable={false}
        onLayout={measureSelf}
        style={[
          styles.tabSlotWrap,
          { width: slotWidth },
          isReorderingThis
            ? [
                styles.liftedTabDroplet,
                {
                  backgroundColor: isDark
                    ? PeekGlassTokens.lensBgDark
                    : PeekGlassTokens.lensBgLight,
                  borderColor: isDark
                    ? PeekGlassTokens.specularRimDark
                    : PeekGlassTokens.specularRimLight,
                },
              ]
            : null,
          isSavedHot || isSavedFlashing
            ? [
                styles.savedCatchAura,
                {
                  backgroundColor: isDark
                    ? PeekGlassTokens.cobaltSoftDark
                    : PeekGlassTokens.cobaltSoftLight,
                  borderColor: PeekGlassTokens.cobalt,
                },
              ]
            : null,
          slotAnimStyle,
        ]}
      >
        <Pressable
          testID={`liquid-tab-${tab.name}`}
          accessibilityRole="tab"
          accessibilityLabel={
            tab.name === 'requests' && hasParkedDraft
              ? `${tab.label} (Draft parked)`
              : tab.label
          }
          accessibilityState={{ selected: isFocused }}
          onPress={() => onTapTab(tab)}
          style={styles.tabBtn}
        >
          <AppSymbol
            name={symbolName}
            size={18}
            color={isHighlighted ? activeColor : idleColor}
            weight={isHighlighted ? 'semibold' : 'medium'}
            filled={isFocused || isSplitLit || isSavedFlashing}
          />
          <AppText
            variant="micro"
            color={isHighlighted ? activeColor : idleColor}
            numberOfLines={1}
            style={styles.tabLabel}
          >
            {tab.name === 'saved' && isSavedFlashing ? 'Saved!' : tab.label}
          </AppText>

          {/* #2 Blue Pen Droplet Badge on Inbox when a draft is parked */}
          {tab.name === 'requests' && hasParkedDraft ? (
            <View
              testID="inbox-parked-draft-badge"
              style={[
                styles.penBadge,
                {
                  backgroundColor: PeekGlassTokens.cobalt,
                  borderColor: isDark ? '#171920' : '#FFFFFF',
                },
              ]}
            >
              <AppSymbol name="pencil" size={9} color="#FFFFFF" weight="bold" />
            </View>
          ) : tab.name === 'requests' && unreadCount > 0 ? (
            <View
              testID="inbox-unread-badge"
              style={[
                styles.unreadBadge,
                { borderColor: isDark ? '#171920' : '#FFFFFF' },
              ]}
            >
              <AppText variant="micro" color="#FFFFFF" style={styles.unreadBadgeText}>
                {unreadCount > 99 ? '99+' : String(unreadCount)}
              </AppText>
            </View>
          ) : null}
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

export function LiquidGlassTabBar({ state, navigateToTab }: LiquidGlassTabBarProps) {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const reducedMotion = useReducedMotion();

  const user = useAppStore((s) => s.user);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const canAccessHr = isHrUser(user);
  const isHrMode = activeWorkspaceMode === 'hr' && canAccessHr;
  const canChat = canUseChatWorkspace(user);
  const chatUnread = useChatStore((s) => s.unreadTotal);
  const dockMinimized = useScrollMotionStore((s) => s.dockMinimized);
  const setDockMinimized = useScrollMotionStore((s) => s.setDockMinimized);

  // PEEK Gesture Store subscriptions
  const tabOrder = usePeekGestureStore((s) => s.tabOrder);
  const reorderingTab = usePeekGestureStore((s) => s.reorderingTab);
  const savedCatchFlash = usePeekGestureStore((s) => s.savedCatchFlash);
  const dragOverSaved = usePeekGestureStore((s) => Boolean(s.dragSession?.overSaved));
  const parkedDraft = usePeekGestureStore((s) => s.parkedDraft);
  const unreadItems = usePeekGestureStore((s) => s.unreadItems);
  const peekMode = usePeekGestureStore((s) => s.peekMode);
  const setSavedTabRect = usePeekGestureStore((s) => s.setSavedTabRect);
  const triggerHomeScrollToggle = usePeekGestureStore((s) => s.triggerHomeScrollToggle);
  const hopToNextUnread = usePeekGestureStore((s) => s.hopToNextUnread);
  const restoreParkedDraft = usePeekGestureStore((s) => s.restoreParkedDraft);
  const recordHistory = usePeekGestureStore((s) => s.recordHistory);

  const baseTabs = useMemo(
    () => getTabsForWorkspaceMode(activeWorkspaceMode, canAccessHr),
    [activeWorkspaceMode, canAccessHr]
  );
  const primaryTabs = useMemo(
    () => orderTabsByCustomOrder(baseTabs, tabOrder),
    [baseTabs, tabOrder]
  );

  const [menuOpen, setMenuOpen] = useState(false);
  const [pressedTile, setPressedTile] = useState<string | null>(null);
  const lastScrubIndexRef = useRef(-1);
  const prevLensXRef = useRef(0);

  const isDark = theme.mode === 'dark';
  const reduceTransparency = useReduceTransparency();
  const useNativeGlass = !reduceTransparency && canUseNativeLiquidGlass();

  const closedWidth = Math.max(
    260,
    Math.min(342, windowWidth - DOCK_MARGIN_X * 2 - FAB_SIZE - DOCK_GAP)
  );
  const openWidth = Math.max(
    closedWidth,
    Math.min(344, windowWidth - DOCK_MARGIN_X * 2 - FAB_SIZE - DOCK_GAP)
  );
  const slotWidth = (closedWidth - PILL_PADDING * 2) / primaryTabs.length;

  const activeRouteName = state.routes[state.index]?.name ?? 'home';
  const activeTabIndex = useMemo(() => {
    const idx = primaryTabs.findIndex((t) => t.name === activeRouteName);
    return idx >= 0 ? idx : 0;
  }, [activeRouteName, primaryTabs]);

  const inboxSlotIndex = useMemo(
    () => primaryTabs.findIndex((t) => t.name === 'requests'),
    [primaryTabs]
  );

  const showActiveLens = primaryTabs.some((t) => t.name === activeRouteName);
  const showSplitLens =
    peekMode === 'split' && inboxSlotIndex >= 0 && inboxSlotIndex !== activeTabIndex;
  const unreadBadgeCount = useMemo(
    () => unreadItems.filter((item) => item.unread).length,
    [unreadItems]
  );

  // 2nd-order Hooke's law spring blown-crystal glass lozenge shared values
  const morph = useSharedValue(0);
  const fabScale = useSharedValue(1);
  const lensX = useSharedValue(activeTabIndex * slotWidth);
  const lensScaleX = useSharedValue(1);
  const lensScaleY = useSharedValue(1);
  const glintX = useSharedValue(-64);
  const splitLensX = useSharedValue(Math.max(0, inboxSlotIndex) * slotWidth);
  const splitLensOpacity = useSharedValue(0);
  const scrollMinimize = useSharedValue(0);
  const closedWidthSv = useSharedValue(closedWidth);
  const openWidthSv = useSharedValue(openWidth);

  useEffect(() => {
    closedWidthSv.set(closedWidth);
    openWidthSv.set(openWidth);
  }, [closedWidth, closedWidthSv, openWidth, openWidthSv]);

  useEffect(() => {
    setDockMinimized(false);
  }, [activeRouteName, setDockMinimized]);

  useEffect(() => {
    const target = dockMinimized && !menuOpen && peekMode === 'closed' ? 1 : 0;
    if (reducedMotion) {
      scrollMinimize.set(target);
      return;
    }
    scrollMinimize.set(withSpring(target, IOS26_MOTION.pillSpring));
  }, [dockMinimized, menuOpen, peekMode, reducedMotion, scrollMinimize]);

  // Sync blown-crystal active glass lozenge with 2nd-order spring (stiffness 360, damping 25) + velocity squash-stretch
  useEffect(() => {
    const targetX = activeTabIndex * slotWidth;
    const travelPx = Math.abs(targetX - prevLensXRef.current);
    prevLensXRef.current = targetX;

    if (reducedMotion) {
      lensX.set(targetX);
      lensScaleX.set(1);
      lensScaleY.set(1);
      return;
    }

    lensX.set(withSpring(targetX, PEEK_LENS_SPRING));

    if (travelPx > 4) {
      const approxVel = Math.min(720, travelPx * 3.1);
      const { scaleX, scaleY } = computeLensSquashStretch(approxVel);
      lensScaleX.set(
        withSequence(
          withTiming(scaleX, { duration: 105, easing: Easing.out(Easing.quad) }),
          withSpring(1, PEEK_LENS_SPRING)
        )
      );
      lensScaleY.set(
        withSequence(
          withTiming(scaleY, { duration: 105, easing: Easing.out(Easing.quad) }),
          withSpring(1, PEEK_LENS_SPRING)
        )
      );
      glintX.set(-56);
      glintX.set(withTiming(slotWidth + 40, { duration: 320, easing: Easing.out(Easing.cubic) }));
    }
  }, [activeTabIndex, glintX, lensScaleX, lensScaleY, lensX, reducedMotion, slotWidth]);

  // Sync dual split-screen lozenge on Inbox tab (#8)
  useEffect(() => {
    const targetX = Math.max(0, inboxSlotIndex) * slotWidth;
    splitLensX.set(reducedMotion ? targetX : withSpring(targetX, PEEK_LENS_SPRING));
    splitLensOpacity.set(
      withTiming(showSplitLens ? 1 : 0, { duration: reducedMotion ? 120 : 220 })
    );
  }, [inboxSlotIndex, reducedMotion, showSplitLens, slotWidth, splitLensOpacity, splitLensX]);

  // Animate Quick Action Grid morph open / close
  useEffect(() => {
    if (reducedMotion) {
      morph.set(withTiming(menuOpen ? 1 : 0, { duration: 160 }));
      return;
    }
    morph.set(
      withSpring(menuOpen ? 1 : 0, menuOpen ? { damping: 22, stiffness: 285, mass: 0.85 } : PEEK_LENS_SPRING)
    );
  }, [menuOpen, morph, reducedMotion]);

  const navigateToTabSpec = useCallback(
    (target: WorkspaceTabSpec) => {
      const route = state.routes.find((r) => r.name === target.name);
      if (route && navigateToTab) {
        navigateToTab(route.key);
      } else {
        router.navigate(target.href as never);
      }
      recordHistory(target.name as PeekPrimaryTabName, {
        id: `tab-${target.name}`,
        title: target.label,
        subtitle: `Workspace · ${target.label}`,
        badge: 'Tab',
        route: target.href,
        symbol: target.symbol,
      });
    },
    [navigateToTab, recordHistory, router, state.routes]
  );

  // Unified Tap Handler implementing #2 Draft Restore, #3 Scroll Rewind, #4 Next Unread Hop
  const handleTapTab = useCallback(
    (target: WorkspaceTabSpec) => {
      if (target.name !== activeRouteName) {
        triggerPeekTaptic('tap');
        navigateToTabSpec(target);
        if (target.name === 'requests' && usePeekGestureStore.getState().parkedDraft) {
          setTimeout(() => {
            restoreParkedDraft();
          }, 120);
        }
        return;
      }

      // Retapped active Home -> #3 Scroll Rewind
      if (target.name === 'home') {
        const result = triggerHomeScrollToggle();
        if (result === 'noop') {
          triggerPeekTaptic('tap');
        }
        return;
      }

      // Retapped active Inbox -> #2 restore draft if parked, else #4 Next Unread Hop
      if (target.name === 'requests') {
        if (usePeekGestureStore.getState().parkedDraft) {
          restoreParkedDraft();
          return;
        }
        const hopped = hopToNextUnread();
        if (hopped) {
          showFloatingNotice({
            title: `Next Unread · ${hopped.title}`,
            message: hopped.subtitle,
            tone: 'info',
          });
        } else {
          triggerPeekTaptic('tap');
        }
        return;
      }

      triggerPeekTaptic('tap');
    },
    [
      activeRouteName,
      hopToNextUnread,
      navigateToTabSpec,
      restoreParkedDraft,
      triggerHomeScrollToggle,
    ]
  );

  const handleToggleMenu = useCallback(() => {
    triggerPeekTaptic('tap');
    if (!reducedMotion) {
      fabScale.set(
        withSequence(
          withTiming(0.91, { duration: 65, easing: Easing.out(Easing.quad) }),
          withSpring(1, PEEK_LENS_SPRING)
        )
      );
    }
    setMenuOpen((prev) => !prev);
  }, [fabScale, reducedMotion]);

  const handleCloseMenu = useCallback(() => {
    if (menuOpen) {
      triggerPeekTaptic('tap');
      setMenuOpen(false);
    }
  }, [menuOpen]);

  // Smooth horizontal finger scrub directly across the 5-tab capsule
  const scrubGesture = useMemo(() => {
    return Gesture.Pan()
      .enabled(!menuOpen && !reorderingTab)
      .runOnJS(true)
      .activeOffsetX([-12, 12])
      .failOffsetY([-14, 14])
      .onBegin(() => {
        lastScrubIndexRef.current = activeTabIndex;
      })
      .onUpdate((e) => {
        const clampedX = Math.max(
          0,
          Math.min((primaryTabs.length - 1) * slotWidth, e.x - PILL_PADDING - slotWidth / 2)
        );
        lensX.set(clampedX);
        const { scaleX, scaleY } = computeLensSquashStretch(e.velocityX);
        lensScaleX.set(scaleX);
        lensScaleY.set(scaleY);
        const hoveredIdx = Math.max(
          0,
          Math.min(primaryTabs.length - 1, Math.round(clampedX / slotWidth))
        );
        if (hoveredIdx !== lastScrubIndexRef.current) {
          lastScrubIndexRef.current = hoveredIdx;
          triggerPeekTaptic('tick');
        }
      })
      .onEnd((e) => {
        const clampedX = Math.max(
          0,
          Math.min((primaryTabs.length - 1) * slotWidth, e.x - PILL_PADDING - slotWidth / 2)
        );
        const snapIdx = Math.max(
          0,
          Math.min(primaryTabs.length - 1, Math.round(clampedX / slotWidth))
        );
        lensX.set(withSpring(snapIdx * slotWidth, PEEK_LENS_SPRING));
        lensScaleX.set(withSpring(1, PEEK_LENS_SPRING));
        lensScaleY.set(withSpring(1, PEEK_LENS_SPRING));
        const snapped = primaryTabs[snapIdx];
        if (snapped && snapped.name !== activeRouteName) {
          handleTapTab(snapped);
        }
      })
      .onFinalize(() => {
        lensScaleX.set(withSpring(1, PEEK_LENS_SPRING));
        lensScaleY.set(withSpring(1, PEEK_LENS_SPRING));
      });
  }, [
    activeRouteName,
    activeTabIndex,
    handleTapTab,
    lensScaleX,
    lensScaleY,
    lensX,
    menuOpen,
    primaryTabs,
    reorderingTab,
    slotWidth,
  ]);

  const quickActions = useMemo((): QuickActionTile[] => {
    if (isHrMode) {
      const hrTiles: QuickActionTile[] = [
        { key: 'hr-announce', label: 'Broadcast', symbol: 'megaphone', route: '/sheets/hr-announcement', accent: true },
        ...(canAccessHrModule(user, 'attendance')
          ? [{ key: 'hr-att', label: 'People', symbol: 'person.2' as AppSymbolName, route: '/(tabs)/attendance' }]
          : []),
        ...(isCoreModuleEnabled(user, 'projects')
          ? [{ key: 'hr-projects', label: 'Projects', symbol: 'kanban' as AppSymbolName, route: '/apps/projects' }]
          : []),
        ...(canAccessHrModule(user, 'timesheets')
          ? [{ key: 'hr-timesheets', label: 'Timesheets', symbol: 'timer' as AppSymbolName, route: '/hr/timesheets' }]
          : []),
        ...(canAccessHrModule(user, 'leave')
          ? [{ key: 'hr-leave', label: 'HR Leave', symbol: 'calendar' as AppSymbolName, route: '/hr/leave' }]
          : []),
        ...(canAccessHrModule(user, 'payroll')
          ? [{ key: 'hr-pay', label: 'Payroll', symbol: 'creditcard' as AppSymbolName, route: '/hr/payroll' }]
          : []),
        ...(canAccessHrModule(user, 'recruitment')
          ? [{ key: 'hr-ats', label: 'Hiring', symbol: 'briefcase' as AppSymbolName, route: '/hr/recruitment' }]
          : []),
        { key: 'search', label: 'Search', symbol: 'magnifyingglass', route: '/(tabs)/search' },
        ...(canChat
          ? [{ key: 'chat', label: 'Chat', symbol: 'bubble.and.bubble' as AppSymbolName, route: '/chat', badge: chatUnread }]
          : []),
        { key: 'calendar', label: 'Events', symbol: 'bell.badge', route: '/apps/calendar' },
        ...(canAccessHrModule(user, 'documents')
          ? [{ key: 'hr-docs', label: 'HR Docs', symbol: 'folder.lock' as AppSymbolName, route: '/hr/documents' }]
          : []),
        { key: 'hr-hub', label: 'All HR', symbol: 'building', route: '/hr', accent: true },
      ];
      return hrTiles.slice(0, 12);
    }

    const items: QuickActionTile[] = [
      { key: 'punch', label: 'Punch', symbol: 'camera', route: '/ess/smart-punch', accent: true },
      { key: 'shift', label: 'Shift', symbol: 'clock', route: '/(tabs)/attendance', accent: true },
      { key: 'search', label: 'Search', symbol: 'magnifyingglass', route: '/(tabs)/search' },
      { key: 'leave', label: 'Leave', symbol: 'calendar', route: '/ess/leave' },
      { key: 'payroll', label: 'Payslips', symbol: 'creditcard', route: '/ess/payroll' },
      ...(canAccessEssModule(user, 'ewa')
        ? [{ key: 'ewa', label: 'EWA', symbol: 'wallet' as AppSymbolName, route: '/ess/ewa' }]
        : [{ key: 'timesheet', label: 'Timesheet', symbol: 'timer' as AppSymbolName, route: '/ess/timesheet' }]),
      { key: 'claims', label: 'Claims', symbol: 'receipt', route: '/ess/expenses' },
      ...(canChat
        ? [{ key: 'chat', label: 'Chat', symbol: 'bubble.and.bubble' as AppSymbolName, route: '/chat', badge: chatUnread }]
        : [{ key: 'docs-alt', label: 'Docs', symbol: 'folder.lock' as AppSymbolName, route: '/ess/documents' }]),
      { key: 'calendar', label: 'Events', symbol: 'bell.badge', route: '/apps/calendar' },
      ...(isCoreModuleEnabled(user, 'projects')
        ? [{ key: 'projects', label: 'Projects', symbol: 'kanban' as AppSymbolName, route: '/apps/projects' }]
        : [{ key: 'tasks', label: 'Checklist', symbol: 'checkmark.square' as AppSymbolName, route: '/apps/tasks' }]),
      { key: 'people', label: 'People', symbol: 'person.2', route: '/ess/people' },
      canAccessHr
        ? { key: 'hr', label: 'HR Hub', symbol: 'building', route: '/hr', accent: true }
        : { key: 'support', label: 'Help', symbol: 'lifepreserver', route: '/ess/support' },
    ];
    return items.slice(0, 12);
  }, [canAccessHr, canChat, chatUnread, isHrMode, user]);

  // Animated styles driven by `morph`
  const morphContainerStyle = useAnimatedStyle(() => {
    const p = morph.get();
    const cW = closedWidthSv.get();
    const oW = openWidthSv.get();
    const height = interpolate(p, [0, 1], [CLOSED_HEIGHT, OPEN_HEIGHT]);
    const width = interpolate(p, [0, 0.22, 0.55, 1], [cW, cW * 0.93, cW * 0.98, oW]);
    const borderRadius = interpolate(p, [0, 1], [31, 28], Extrapolation.CLAMP);
    return { width, height, borderRadius };
  });

  const tabRowAnimStyle = useAnimatedStyle(() => {
    const p = morph.get();
    return {
      opacity: interpolate(p, [0, 0.34], [1, 0], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(p, [0, 0.34], [1, 0.88], Extrapolation.CLAMP) }],
    };
  });

  const gridAnimStyle = useAnimatedStyle(() => {
    const p = morph.get();
    return {
      opacity: interpolate(p, [0.36, 0.86], [0, 1], Extrapolation.CLAMP),
      transform: [
        { translateY: interpolate(p, [0.32, 1], [10, 0], Extrapolation.CLAMP) },
        { scale: interpolate(p, [0.32, 1], [0.88, 1], Extrapolation.CLAMP) },
      ],
    };
  });

  const lensAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: lensX.get() },
      { scaleX: lensScaleX.get() },
      { scaleY: lensScaleY.get() },
    ],
  }));

  const glintAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: glintX.get() }, { skewX: '-18deg' }],
  }));

  const splitLensAnimStyle = useAnimatedStyle(() => ({
    opacity: splitLensOpacity.get(),
    transform: [
      { translateX: splitLensX.get() },
      { scale: interpolate(splitLensOpacity.get(), [0, 1], [0.88, 1]) },
    ],
  }));

  const fabWrapAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: fabScale.get() }],
  }));

  const fabIconAnimStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${interpolate(morph.get(), [0, 1], [0, 45])}deg` }],
  }));

  const backdropAnimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(morph.get(), [0, 1], [0, 1], Extrapolation.CLAMP),
  }));

  const dockScrollStyle = useAnimatedStyle(() => {
    const m = scrollMinimize.get();
    return {
      opacity: interpolate(m, [0, 1], [1, 0.92]),
      transform: [
        { translateY: interpolate(m, [0, 1], [0, 9]) },
        { scale: interpolate(m, [0, 1], [1, 0.95]) },
      ],
    };
  });

  // Sunlit White iOS 26 Liquid Glass Capsule material tokens
  const capsuleBg = isDark ? PeekGlassTokens.capsuleBgDark : PeekGlassTokens.capsuleBgLight;
  const capsuleBorder = isDark
    ? PeekGlassTokens.specularRimDark
    : PeekGlassTokens.specularRimLight;
  const lensBg = isDark ? PeekGlassTokens.lensBgDark : PeekGlassTokens.lensBgLight;
  const splitLensBg = isDark
    ? PeekGlassTokens.splitLensBgDark
    : PeekGlassTokens.splitLensBgLight;
  const activeColor = isDark ? '#58A6FF' : PeekGlassTokens.cobalt;
  const idleColor = isDark ? 'rgba(241, 245, 249, 0.76)' : 'rgba(23, 21, 18, 0.72)';
  const tileBg = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(23, 21, 18, 0.05)';
  const tilePressedBg = isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(23, 21, 18, 0.12)';

  const webGlassStyle =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(28px) saturate(215%)',
          WebkitBackdropFilter: 'blur(28px) saturate(215%)',
          boxShadow: isDark
            ? '0 18px 40px -10px rgba(0, 0, 0, 0.56), inset 0 1.5px 0 rgba(255, 255, 255, 0.18)'
            : '0 18px 38px -10px rgba(14, 18, 30, 0.22), 0 6px 14px -4px rgba(14, 18, 30, 0.10), inset 0 1.5px 0 rgba(255, 255, 255, 0.98)',
        } as object)
      : undefined;

  const webLensShadow =
    Platform.OS === 'web'
      ? ({
          boxShadow: isDark
            ? '0 6px 16px -4px rgba(0, 0, 0, 0.45), inset 0 1.5px 0 rgba(255, 255, 255, 0.24)'
            : '0 8px 18px -4px rgba(14, 20, 36, 0.16), inset 0 2px 1px #FFFFFF, inset 0 -2px 3px rgba(0, 122, 255, 0.22)',
        } as object)
      : undefined;

  const bottomOffset = Math.max(insets.bottom, 12) + 6;

  return (
    <>
      <Animated.View
        pointerEvents={menuOpen ? 'auto' : 'none'}
        style={[
          styles.backdrop,
          { backgroundColor: isDark ? 'rgba(0, 0, 0, 0.28)' : 'rgba(23, 21, 18, 0.08)' },
          backdropAnimStyle,
        ]}
      >
        <Pressable
          accessibilityLabel="Close quick actions menu"
          style={StyleSheet.absoluteFill}
          onPress={handleCloseMenu}
        />
      </Animated.View>

      <Animated.View
        testID="liquid-footer-dock"
        pointerEvents="box-none"
        style={[styles.dockWrap, { bottom: bottomOffset }, dockScrollStyle]}
      >
        <LiquidGlassContainer
          spacing={14}
          pointerEvents="box-none"
          style={styles.dockGlassRow}
        >
          {/* Sunlit White iOS 26 Liquid Glass 5-Tab Capsule ↔ Quick-Action Grid */}
          <Animated.View
            testID="liquid-morph-pill"
            style={[
              styles.morphPill,
              useNativeGlass
                ? styles.nativeGlassHost
                : {
                    backgroundColor: capsuleBg,
                    borderColor: capsuleBorder,
                  },
              webGlassStyle,
              morphContainerStyle,
              reorderingTab ? styles.overflowVisible : styles.overflowHidden,
            ]}
          >
            {useNativeGlass ? (
              <LiquidGlassSurface
                variant="pill"
                glassEffectStyle={{ style: 'regular', animate: true, animationDuration: 0.28 }}
                isInteractive
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  { borderRadius: menuOpen ? 28 : 999 },
                ]}
              />
            ) : null}

            {/* Crisp #FFFFFF top specular crescent rim */}
            <View
              pointerEvents="none"
              style={[
                styles.topSpecularRim,
                {
                  backgroundColor: isDark
                    ? 'rgba(255, 255, 255, 0.22)'
                    : 'rgba(255, 255, 255, 0.94)',
                },
              ]}
            />

            {/* Layer 1: 5 PEEK Tabs + Blown-Crystal 2nd-Order Spring Glass Lozenges */}
            <GestureDetector gesture={scrubGesture}>
              <Animated.View
                pointerEvents={menuOpen ? 'none' : 'auto'}
                style={[styles.tabRow, tabRowAnimStyle]}
              >
                {/* Primary Active Blown-Crystal Glass Lozenge Lens */}
                {showActiveLens ? (
                  <Animated.View
                    testID="liquid-active-pill"
                    pointerEvents="none"
                    style={[
                      styles.activeLens,
                      {
                        width: slotWidth,
                        backgroundColor: lensBg,
                        borderColor: capsuleBorder,
                      },
                      webLensShadow,
                      lensAnimStyle,
                    ]}
                  >
                    <View
                      style={[
                        styles.lensSpecularTop,
                        {
                          backgroundColor: isDark
                            ? 'rgba(255, 255, 255, 0.25)'
                            : 'rgba(255, 255, 255, 0.95)',
                        },
                      ]}
                    />
                    <Animated.View
                      style={[
                        styles.lensGlint,
                        {
                          backgroundColor: isDark
                            ? 'rgba(255, 255, 255, 0.16)'
                            : 'rgba(255, 255, 255, 0.72)',
                        },
                        glintAnimStyle,
                      ]}
                    />
                    <View
                      style={[
                        styles.lensCobaltCaustic,
                        {
                          backgroundColor: isDark
                            ? 'rgba(88, 166, 255, 0.34)'
                            : 'rgba(0, 122, 255, 0.32)',
                        },
                      ]}
                    />
                  </Animated.View>
                ) : null}

                {/* Secondary Dual Blown-Crystal Glass Lozenge for Split-Screen Lock (#8) */}
                {inboxSlotIndex >= 0 ? (
                  <Animated.View
                    testID="liquid-split-pill"
                    pointerEvents="none"
                    style={[
                      styles.activeLens,
                      {
                        width: slotWidth,
                        backgroundColor: splitLensBg,
                        borderColor: PeekGlassTokens.cobalt,
                      },
                      splitLensAnimStyle,
                    ]}
                  />
                ) : null}

                {primaryTabs.map((tab, index) => {
                  const isFocused = activeRouteName === tab.name;
                  const isSplitLit = peekMode === 'split' && tab.name === 'requests';
                  return (
                    <PeekTabSlot
                      key={tab.name}
                      tab={tab}
                      slotIndex={index}
                      totalSlots={primaryTabs.length}
                      slotWidth={slotWidth}
                      windowHeight={windowHeight}
                      isFocused={isFocused}
                      isSplitLit={isSplitLit}
                      isReorderingThis={reorderingTab === tab.name}
                      isSavedHot={tab.name === 'saved' && dragOverSaved}
                      isSavedFlashing={tab.name === 'saved' && savedCatchFlash}
                      hasParkedDraft={tab.name === 'requests' && Boolean(parkedDraft)}
                      unreadCount={tab.name === 'requests' ? unreadBadgeCount : 0}
                      activeColor={activeColor}
                      idleColor={idleColor}
                      isDark={isDark}
                      menuOpen={menuOpen}
                      onTapTab={handleTapTab}
                      onMeasureSavedTab={tab.name === 'saved' ? setSavedTabRect : undefined}
                    />
                  );
                })}
              </Animated.View>
            </GestureDetector>

            {/* Layer 2: Expanded Quick-Action Grid */}
            <Animated.View
              testID="liquid-action-grid"
              pointerEvents={menuOpen ? 'auto' : 'none'}
              style={[styles.gridWrap, gridAnimStyle]}
            >
              {quickActions.map((item) => {
                const isPressed = pressedTile === item.key;
                return (
                  <Pressable
                    key={item.key}
                    testID={`liquid-action-${item.key}`}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    onPressIn={() => setPressedTile(item.key)}
                    onPressOut={() => setPressedTile(null)}
                    onPress={() => {
                      triggerPeekTaptic('tap');
                      setMenuOpen(false);
                      router.push(item.route as never);
                    }}
                    style={styles.gridItem}
                  >
                    <View
                      style={[
                        styles.tileSquare,
                        {
                          backgroundColor: isPressed
                            ? tilePressedBg
                            : item.accent
                              ? isDark
                                ? PeekGlassTokens.cobaltSoftDark
                                : PeekGlassTokens.cobaltSoftLight
                              : tileBg,
                        },
                      ]}
                    >
                      {item.symbol === 'folder.lock' || item.symbol === 'folder' ? (
                        <FolderFileIcon size={22} />
                      ) : (
                        <AppSymbol
                          name={item.symbol}
                          size={20}
                          color={item.accent ? activeColor : idleColor}
                          weight="semibold"
                          filled={Boolean(item.accent)}
                        />
                      )}
                      {item.badge && item.badge > 0 ? (
                        <View style={[styles.tileBadge, { backgroundColor: PeekGlassTokens.cobalt }]}>
                          <AppText variant="micro" color="#FFFFFF" style={styles.tileBadgeText}>
                            {item.badge > 99 ? '99+' : String(item.badge)}
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                    <AppText
                      variant="micro"
                      color={item.accent ? activeColor : theme.textSecondary}
                      numberOfLines={1}
                      style={styles.tileLabel}
                    >
                      {item.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </Animated.View>
          </Animated.View>

          {/* Compact Detached Circular Liquid Glass '+' / '×' Action Button */}
          <Animated.View style={fabWrapAnimStyle}>
            <LiquidGlassSurface
              variant="pill"
              glassEffectStyle={{ style: 'regular', animate: true, animationDuration: 0.24 }}
              isInteractive
              tintColor={menuOpen ? PeekGlassTokens.cobalt : undefined}
              disableNativeGlass={!useNativeGlass}
              style={[
                styles.fabButton,
                useNativeGlass
                  ? styles.nativeGlassHost
                  : {
                      backgroundColor: menuOpen ? PeekGlassTokens.cobalt : capsuleBg,
                      borderColor: menuOpen ? PeekGlassTokens.cobalt : capsuleBorder,
                    },
                webGlassStyle,
              ]}
            >
              <Pressable
                testID="liquid-fab-toggle"
                accessibilityRole="button"
                accessibilityLabel={menuOpen ? 'Close quick actions' : 'Open quick actions'}
                accessibilityState={{ expanded: menuOpen }}
                onPress={handleToggleMenu}
                style={styles.fabHitArea}
              >
                <Animated.View style={fabIconAnimStyle}>
                  <AppSymbol
                    name="plus"
                    size={21}
                    color={menuOpen ? '#FFFFFF' : idleColor}
                    weight="semibold"
                  />
                </Animated.View>
              </Pressable>
            </LiquidGlassSurface>
          </Animated.View>
        </LiquidGlassContainer>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 40,
  },
  dockWrap: {
    position: 'absolute',
    left: DOCK_MARGIN_X,
    right: DOCK_MARGIN_X,
    zIndex: 55,
  },
  dockGlassRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: DOCK_GAP,
  },
  nativeGlassHost: {
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  morphPill: {
    borderWidth: 1,
    borderCurve: 'continuous',
    justifyContent: 'center',
    shadowColor: '#0E121E',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 10,
  },
  overflowHidden: {
    overflow: 'hidden',
  },
  overflowVisible: {
    overflow: 'visible',
  },
  topSpecularRim: {
    position: 'absolute',
    left: 20,
    right: 20,
    top: 1.5,
    height: 2,
    borderRadius: 999,
    zIndex: 12,
  },
  tabRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: CLOSED_HEIGHT,
    paddingHorizontal: PILL_PADDING,
    flexDirection: 'row',
    alignItems: 'center',
  },
  activeLens: {
    position: 'absolute',
    left: PILL_PADDING,
    top: PILL_PADDING,
    height: LENS_HEIGHT,
    borderRadius: 999,
    borderWidth: 1,
    overflow: 'hidden',
    zIndex: 1,
    shadowColor: '#0E1424',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 4,
  },
  lensSpecularTop: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: 2,
    height: 3,
    borderRadius: 999,
  },
  lensGlint: {
    position: 'absolute',
    top: -6,
    bottom: -6,
    width: 24,
  },
  lensCobaltCaustic: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 2,
    height: 3,
    borderRadius: 999,
  },
  tabSlotWrap: {
    height: LENS_HEIGHT,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liftedTabDroplet: {
    borderWidth: 1.2,
    shadowColor: '#0E121E',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.28,
    shadowRadius: 22,
    elevation: 12,
  },
  savedCatchAura: {
    borderWidth: 1.4,
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 8,
  },
  tabBtn: {
    width: '100%',
    height: CLOSED_HEIGHT,
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabLabel: {
    fontSize: 9.5,
    lineHeight: 11,
    letterSpacing: 0.05,
  },
  penBadge: {
    position: 'absolute',
    top: 6,
    right: 7,
    width: 17,
    height: 17,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.42,
    shadowRadius: 6,
    elevation: 4,
  },
  unreadBadge: {
    position: 'absolute',
    top: 6,
    right: 7,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 999,
    backgroundColor: '#FF3B30',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadgeText: {
    fontSize: 8.5,
    lineHeight: 10,
    fontWeight: '700',
  },
  gridWrap: {
    width: '100%',
    height: OPEN_HEIGHT,
    paddingHorizontal: 14,
    paddingTop: 18,
    paddingBottom: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'space-between',
    justifyContent: 'space-between',
  },
  gridItem: {
    width: '23%',
    alignItems: 'center',
    gap: 6,
  },
  tileSquare: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: {
    fontSize: 10,
    textAlign: 'center',
  },
  tileBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileBadgeText: {
    fontSize: 9.5,
    lineHeight: 11,
    fontWeight: '700',
  },
  fabButton: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E121E',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 8,
  },
  fabHitArea: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
