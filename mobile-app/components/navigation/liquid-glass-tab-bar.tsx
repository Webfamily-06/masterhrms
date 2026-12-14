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
import { getTabsForWorkspaceMode } from '@/components/navigation/workspace-tabs';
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
import { canUseChatWorkspace } from '@/types/chat';
import { impactLight } from '@/utils/haptics';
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

const CLOSED_HEIGHT = 58;
const OPEN_HEIGHT = 284;
const FAB_SIZE = 58;
const DOCK_GAP = 12;
const DOCK_MARGIN_X = 16;
const PILL_PADDING = 6;
const LENS_HEIGHT = 46;

interface LiquidGlassTabBarProps {
  state: {
    index: number;
    routes: ReadonlyArray<{ key: string; name: string }>;
  };
  navigateToTab?: (routeKey: string) => void;
}

export function LiquidGlassTabBar({ state, navigateToTab }: LiquidGlassTabBarProps) {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const user = useAppStore((s) => s.user);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const canAccessHr = isHrUser(user);
  const isHrMode = activeWorkspaceMode === 'hr' && canAccessHr;
  const primaryTabs = useMemo(
    () => getTabsForWorkspaceMode(activeWorkspaceMode, canAccessHr),
    [activeWorkspaceMode, canAccessHr]
  );
  const canChat = canUseChatWorkspace(user);
  const chatUnread = useChatStore((s) => s.unreadTotal);
  const dockMinimized = useScrollMotionStore((s) => s.dockMinimized);
  const setDockMinimized = useScrollMotionStore((s) => s.setDockMinimized);

  const [menuOpen, setMenuOpen] = useState(false);
  const [pressedTile, setPressedTile] = useState<string | null>(null);
  const lastScrubIndexRef = useRef(-1);

  const isDark = theme.mode === 'dark';
  const reduceTransparency = useReduceTransparency();
  const useNativeGlass = !reduceTransparency && canUseNativeLiquidGlass();

  const closedWidth = Math.max(
    240,
    Math.min(316, windowWidth - DOCK_MARGIN_X * 2 - FAB_SIZE - DOCK_GAP)
  );
  const openWidth = Math.max(
    closedWidth,
    Math.min(324, windowWidth - DOCK_MARGIN_X * 2 - FAB_SIZE - 8)
  );
  const slotWidth = (closedWidth - PILL_PADDING * 2) / primaryTabs.length;

  const activeRouteName = state.routes[state.index]?.name ?? 'home';
  const activeTabIndex = useMemo(() => {
    const idx = primaryTabs.findIndex((t) => t.name === activeRouteName);
    return idx >= 0 ? idx : 0;
  }, [activeRouteName, primaryTabs]);

  const showActiveLens = primaryTabs.some((t) => t.name === activeRouteName);

  // Reanimated shared values matching .reanimate/footer-tabbar/spec.md
  const morph = useSharedValue(0);
  const fabScale = useSharedValue(1);
  const lensX = useSharedValue(activeTabIndex * slotWidth);
  const lensStretch = useSharedValue(0);
  const scrubbing = useSharedValue(0);
  const scrollMinimize = useSharedValue(0);
  const closedWidthSv = useSharedValue(closedWidth);
  const openWidthSv = useSharedValue(openWidth);

  useEffect(() => {
    closedWidthSv.set(closedWidth);
    openWidthSv.set(openWidth);
  }, [closedWidth, closedWidthSv, openWidth, openWidthSv]);

  // Always restore dock to full scale when switching tabs
  useEffect(() => {
    setDockMinimized(false);
  }, [activeRouteName, setDockMinimized]);

  useEffect(() => {
    const target = dockMinimized && !menuOpen ? 1 : 0;
    if (reducedMotion) {
      scrollMinimize.set(target);
      return;
    }
    scrollMinimize.set(withSpring(target, IOS26_MOTION.pillSpring));
  }, [dockMinimized, menuOpen, reducedMotion, scrollMinimize]);

  // Sync active sliding pill position & liquid stretch pulse when active tab changes
  useEffect(() => {
    const targetX = activeTabIndex * slotWidth;
    if (reducedMotion) {
      lensX.set(targetX);
      return;
    }
    lensX.set(
      withSpring(targetX, {
        damping: 20,
        stiffness: 290,
        mass: 0.85,
      })
    );
    lensStretch.set(
      withSequence(
        withTiming(1, { duration: 110, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 150, easing: Easing.out(Easing.cubic) })
      )
    );
  }, [activeTabIndex, lensStretch, lensX, reducedMotion, slotWidth]);

  // Animate morph open / close matching exact 30fps reference timing (open ~300ms, close ~240ms)
  useEffect(() => {
    if (reducedMotion) {
      morph.set(withTiming(menuOpen ? 1 : 0, { duration: 160 }));
      return;
    }
    if (menuOpen) {
      morph.set(
        withSpring(1, {
          damping: 22,
          stiffness: 285,
          mass: 0.85,
        })
      );
    } else {
      morph.set(
        withSpring(0, {
          damping: 24,
          stiffness: 330,
          mass: 0.82,
        })
      );
    }
  }, [menuOpen, morph, reducedMotion]);

  const navigateToIndex = useCallback(
    (index: number) => {
      const target = primaryTabs[index];
      if (!target) return;
      const route = state.routes.find((r) => r.name === target.name);
      void impactLight();
      if (route && navigateToTab) {
        navigateToTab(route.key);
      } else {
        router.navigate(target.href as never);
      }
    },
    [navigateToTab, primaryTabs, router, state.routes]
  );

  const handleToggleMenu = useCallback(() => {
    void impactLight();
    if (!reducedMotion) {
      fabScale.set(
        withSequence(
          withTiming(0.91, { duration: 65, easing: Easing.out(Easing.quad) }),
          withTiming(1, { duration: 165, easing: Easing.out(Easing.back(1.7)) })
        )
      );
    }
    setMenuOpen((prev) => !prev);
  }, [fabScale, reducedMotion]);

  const handleCloseMenu = useCallback(() => {
    if (menuOpen) {
      void impactLight();
      setMenuOpen(false);
    }
  }, [menuOpen]);

  // Interactive finger scrub directly across the 4-tab pill bar (matches 00:01.25–00:03.25 in video)
  const scrubGesture = useMemo(() => {
    return Gesture.Pan()
      .enabled(!menuOpen)
      .runOnJS(true)
      .activeOffsetX([-10, 10])
      .failOffsetY([-18, 18])
      .onBegin(() => {
        lastScrubIndexRef.current = activeTabIndex;
      })
      .onStart(() => {
        scrubbing.set(withTiming(1, { duration: 120 }));
      })
      .onUpdate((e) => {
        const clampedX = Math.max(
          0,
          Math.min((primaryTabs.length - 1) * slotWidth, e.x - PILL_PADDING - slotWidth / 2)
        );
        lensX.set(clampedX);
        const hoveredIdx = Math.max(
          0,
          Math.min(primaryTabs.length - 1, Math.round(clampedX / slotWidth))
        );
        if (hoveredIdx !== lastScrubIndexRef.current) {
          lastScrubIndexRef.current = hoveredIdx;
          void impactLight();
        }
      })
      .onEnd((e) => {
        scrubbing.set(withTiming(0, { duration: 150 }));
        const clampedX = Math.max(
          0,
          Math.min((primaryTabs.length - 1) * slotWidth, e.x - PILL_PADDING - slotWidth / 2)
        );
        const snapIdx = Math.max(
          0,
          Math.min(primaryTabs.length - 1, Math.round(clampedX / slotWidth))
        );
        lensX.set(withSpring(snapIdx * slotWidth, { damping: 20, stiffness: 290, mass: 0.85 }));
        if (snapIdx !== activeTabIndex) {
          navigateToIndex(snapIdx);
        }
      })
      .onFinalize(() => {
        scrubbing.set(withTiming(0, { duration: 150 }));
      });
  }, [activeTabIndex, lensX, menuOpen, navigateToIndex, primaryTabs.length, scrubbing, slotWidth]);

  const quickActions = useMemo((): QuickActionTile[] => {
    if (isHrMode) {
      const hrTiles: QuickActionTile[] = [
        { key: 'hr-announce', label: 'Broadcast', symbol: 'megaphone', route: '/sheets/hr-announcement', accent: true },
        ...(canAccessHrModule(user, 'attendance')
          ? [{ key: 'hr-att', label: 'Roll Call', symbol: 'clock' as AppSymbolName, route: '/hr/attendance' }]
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
        ...(canAccessHrModule(user, 'lifecycle')
          ? [{ key: 'hr-life', label: 'Lifecycle', symbol: 'award' as AppSymbolName, route: '/hr/lifecycle' }]
          : []),
        ...(canChat
          ? [{ key: 'chat', label: 'Chat', symbol: 'bubble.and.bubble' as AppSymbolName, route: '/chat', badge: chatUnread }]
          : []),
        { key: 'calendar', label: 'Events', symbol: 'bell.badge', route: '/apps/calendar' },
        ...(canAccessHrModule(user, 'documents')
          ? [{ key: 'hr-docs', label: 'HR Docs', symbol: 'folder.lock' as AppSymbolName, route: '/hr/documents' }]
          : []),
        ...(canAccessHrModule(user, 'assets')
          ? [{ key: 'hr-assets', label: 'Assets', symbol: 'laptop' as AppSymbolName, route: '/hr/assets' }]
          : []),
        ...(canAccessHrModule(user, 'reports')
          ? [{ key: 'hr-reports', label: 'Reports', symbol: 'chart.line.uptrend' as AppSymbolName, route: '/hr/reports' }]
          : []),
        { key: 'hr-hub', label: 'All HR', symbol: 'building', route: '/hr', accent: true },
      ];
      return hrTiles.slice(0, 12);
    }

    const items: QuickActionTile[] = [
      { key: 'punch', label: 'Punch', symbol: 'camera', route: '/ess/smart-punch', accent: true },
      { key: 'leave', label: 'Leave', symbol: 'calendar', route: '/ess/leave' },
      { key: 'payroll', label: 'Payslips', symbol: 'creditcard', route: '/ess/payroll' },
      ...(canAccessEssModule(user, 'ewa')
        ? [{ key: 'ewa', label: 'EWA', symbol: 'wallet' as AppSymbolName, route: '/ess/ewa' }]
        : [{ key: 'timesheet', label: 'Timesheet', symbol: 'clock' as AppSymbolName, route: '/ess/timesheet' }]),
      { key: 'claims', label: 'Claims', symbol: 'receipt', route: '/ess/expenses' },
      ...(canChat
        ? [{ key: 'chat', label: 'Chat', symbol: 'bubble.and.bubble' as AppSymbolName, route: '/chat', badge: chatUnread }]
        : [{ key: 'docs-alt', label: 'Docs', symbol: 'folder.lock' as AppSymbolName, route: '/ess/documents' }]),
      { key: 'calendar', label: 'Events', symbol: 'bell.badge', route: '/apps/calendar' },
      ...(isCoreModuleEnabled(user, 'projects')
        ? [{ key: 'projects', label: 'Projects', symbol: 'kanban' as AppSymbolName, route: '/apps/projects' }]
        : [{ key: 'tasks', label: 'Checklist', symbol: 'checkmark.square' as AppSymbolName, route: '/apps/tasks' }]),
      { key: 'people', label: 'People', symbol: 'person.2', route: '/ess/people' },
      { key: 'docs', label: 'Docs', symbol: 'folder.lock', route: '/ess/documents' },
      { key: 'support', label: 'Help', symbol: 'lifepreserver', route: '/ess/support' },
      canAccessHr
        ? { key: 'hr', label: 'HR Hub', symbol: 'building', route: '/hr', accent: true }
        : { key: 'apps', label: 'Explore', symbol: 'square.grid.2x2', route: '/(tabs)/apps', accent: true },
    ];
    return items.slice(0, 12);
  }, [canAccessHr, canChat, chatUnread, isHrMode, user]);

  // Animated styles driven by `morph` (0 = 4-tab pill, 1 = 4×3 quick-action grid)
  const morphContainerStyle = useAnimatedStyle(() => {
    const p = morph.get();
    const cW = closedWidthSv.get();
    const oW = openWidthSv.get();
    const height = interpolate(p, [0, 1], [CLOSED_HEIGHT, OPEN_HEIGHT]);
    // Signature subtle liquid squeeze dip around p=0.22 before expanding outward to openWidth
    const width = interpolate(
      p,
      [0, 0.22, 0.55, 1],
      [cW, cW * 0.91, cW * 0.97, oW]
    );
    const borderRadius = interpolate(p, [0, 1], [29, 28], Extrapolation.CLAMP);
    return {
      width,
      height,
      borderRadius,
    };
  });

  const tabRowAnimStyle = useAnimatedStyle(() => {
    const p = morph.get();
    const opacity = interpolate(p, [0, 0.34], [1, 0], Extrapolation.CLAMP);
    const scale = interpolate(p, [0, 0.34], [1, 0.86], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ scale }],
    };
  });

  const gridAnimStyle = useAnimatedStyle(() => {
    const p = morph.get();
    const opacity = interpolate(p, [0.36, 0.86], [0, 1], Extrapolation.CLAMP);
    const scale = interpolate(p, [0.32, 1], [0.88, 1], Extrapolation.CLAMP);
    const translateY = interpolate(p, [0.32, 1], [10, 0], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ translateY }, { scale }],
    };
  });

  const lensAnimStyle = useAnimatedStyle(() => {
    const stretch = Math.max(lensStretch.get(), scrubbing.get());
    const scaleX = interpolate(stretch, [0, 1], [1, 1.18]);
    const scaleY = interpolate(stretch, [0, 1], [1, 1.08]);
    return {
      transform: [{ translateX: lensX.get() }, { scaleX }, { scaleY }],
    };
  });

  const fabWrapAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: fabScale.get() }],
  }));

  const fabIconAnimStyle = useAnimatedStyle(() => {
    const deg = interpolate(morph.get(), [0, 1], [0, 45]);
    return {
      transform: [{ rotate: `${deg}deg` }],
    };
  });

  const backdropAnimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(morph.get(), [0, 1], [0, 1], Extrapolation.CLAMP),
  }));

  const dockScrollStyle = useAnimatedStyle(() => {
    const m = scrollMinimize.get();
    return {
      opacity: interpolate(m, [0, 1], [1, 0.90]),
      transform: [
        { translateY: interpolate(m, [0, 1], [0, 11]) },
        { scale: interpolate(m, [0, 1], [1, 0.94]) },
      ],
    };
  });

  // Liquid Glass + Monochrome-Noir Reference UI active pill tokens (Light & Dark Mode)
  const glassBg = isDark ? 'rgba(24, 27, 36, 0.78)' : 'rgba(255, 255, 255, 0.78)';
  const glassBorder = isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.92)';
  const lensBg = theme.brandPrimary;
  const tileBg = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(20, 21, 25, 0.055)';
  const tilePressedBg = isDark ? 'rgba(255, 255, 255, 0.20)' : 'rgba(20, 21, 25, 0.13)';
  const iconActiveColor = theme.textOnBrand;
  const iconIdleColor = isDark ? 'rgba(241, 245, 249, 0.78)' : 'rgba(20, 21, 25, 0.72)';

  const webGlassStyle =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(28px) saturate(200%)',
          WebkitBackdropFilter: 'blur(28px) saturate(200%)',
          boxShadow: isDark
            ? '0 14px 36px rgba(0, 0, 0, 0.52), inset 0 1.5px 0 rgba(255, 255, 255, 0.16)'
            : '0 12px 32px rgba(15, 23, 42, 0.12), inset 0 1.5px 0 rgba(255, 255, 255, 0.98)',
        } as object)
      : undefined;

  const bottomOffset = Math.max(insets.bottom, 12) + 4;

  return (
    <>
      {/* Transparent tap-away backdrop when Quick Action Grid is expanded */}
      <Animated.View
        pointerEvents={menuOpen ? 'auto' : 'none'}
        style={[
          styles.backdrop,
          { backgroundColor: isDark ? 'rgba(0, 0, 0, 0.24)' : 'rgba(15, 23, 42, 0.08)' },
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
          spacing={18}
          pointerEvents="box-none"
          style={styles.dockGlassRow}
        >
          {/* Left Morphing Liquid Glass Pill ↔ 4×3 Quick Action Grid */}
          <Animated.View
            testID="liquid-morph-pill"
            style={[
              styles.morphPill,
              useNativeGlass
                ? styles.nativeGlassHost
                : {
                    backgroundColor: glassBg,
                    borderColor: glassBorder,
                  },
              webGlassStyle,
              morphContainerStyle,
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
                  { borderRadius: menuOpen ? 26 : 29 },
                ]}
              />
            ) : null}
            {/* Layer 1: 4 Primary Tabs + Sliding Liquid Lens Capsule */}
            <GestureDetector gesture={scrubGesture}>
              <Animated.View
                pointerEvents={menuOpen ? 'none' : 'auto'}
                style={[styles.tabRow, tabRowAnimStyle]}
              >
                {showActiveLens ? (
                  <Animated.View
                    testID="liquid-active-pill"
                    pointerEvents="none"
                    style={[
                      styles.activeLens,
                      {
                        width: slotWidth,
                        backgroundColor: lensBg,
                      },
                      lensAnimStyle,
                    ]}
                  />
                ) : null}

                {primaryTabs.map((tab, index) => {
                  const isFocused = activeRouteName === tab.name;
                  return (
                    <Pressable
                      key={tab.name}
                      testID={`liquid-tab-${index}`}
                      accessibilityRole="tab"
                      accessibilityLabel={tab.label}
                      accessibilityState={{ selected: isFocused }}
                      onPress={() => navigateToIndex(index)}
                      style={[styles.tabBtn, { width: slotWidth }]}
                    >
                      <AppSymbol
                        name={tab.symbol}
                        size={20}
                        color={isFocused ? iconActiveColor : iconIdleColor}
                        weight={isFocused ? 'semibold' : 'medium'}
                        filled={isFocused}
                      />
                    </Pressable>
                  );
                })}
              </Animated.View>
            </GestureDetector>

            {/* Layer 2: Expanded 4×3 Master HRMS Quick-Action Grid */}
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
                      void impactLight();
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
                              ? theme.bgBrandSoft
                              : tileBg,
                        },
                      ]}
                    >
                      {item.symbol === 'folder.lock' || item.symbol === 'folder' ? (
                        <FolderFileIcon size={22} />
                      ) : (
                        <AppSymbol
                          name={item.symbol}
                          size={21}
                          color={item.accent ? theme.brandPrimary : iconIdleColor}
                          weight="semibold"
                          filled={Boolean(item.accent)}
                        />
                      )}
                      {item.badge && item.badge > 0 ? (
                        <View style={[styles.tileBadge, { backgroundColor: theme.brandPrimary }]}>
                          <AppText variant="micro" color={theme.textOnBrand} style={styles.tileBadgeText}>
                            {item.badge > 99 ? '99+' : String(item.badge)}
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                    <AppText
                      variant="micro"
                      color={item.accent ? theme.brandPrimary : theme.textSecondary}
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

          {/* Right Detached Circular Liquid Glass '+' / '×' Toggle Button */}
          <Animated.View style={fabWrapAnimStyle}>
            <LiquidGlassSurface
              variant="pill"
              glassEffectStyle={{ style: 'regular', animate: true, animationDuration: 0.24 }}
              isInteractive
              tintColor={menuOpen ? theme.brandPrimary : undefined}
              disableNativeGlass={!useNativeGlass}
              style={[
                styles.fabButton,
                useNativeGlass
                  ? styles.nativeGlassHost
                  : {
                      backgroundColor: menuOpen ? theme.brandPrimary : glassBg,
                      borderColor: menuOpen ? theme.brandPrimary : glassBorder,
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
                    size={23}
                    color={menuOpen ? theme.textOnBrand : iconIdleColor}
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
    zIndex: 50,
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
  fabHitArea: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  morphPill: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: 'continuous',
    justifyContent: 'center',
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
    borderRadius: LENS_HEIGHT / 2,
    borderCurve: 'continuous',
  },
  tabBtn: {
    height: CLOSED_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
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
    width: 50,
    height: 50,
    borderRadius: 15,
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
    borderRadius: FAB_SIZE / 2,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
