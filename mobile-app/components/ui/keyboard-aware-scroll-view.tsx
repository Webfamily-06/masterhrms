import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  type KeyboardEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewProps,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';

interface KeyboardScrollContextValue {
  scrollToFocused: () => void;
}

const KeyboardScrollContext = createContext<KeyboardScrollContextValue>({
  scrollToFocused: () => {},
});

export function useKeyboardAwareScroll() {
  return useContext(KeyboardScrollContext);
}

export interface KeyboardAwareScrollViewProps extends ScrollViewProps {
  /** Extra breathing room (px) kept below the focused input above the keyboard. Default: 108 */
  extraScrollHeight?: number;
  /** Extra static bottom cushion added when the keyboard is open. Default: 48 */
  extraBottomPadding?: number;
  /** Enable auto-scrolling the focused TextInput cleanly above the keyboard. Default: true */
  enableAutoScroll?: boolean;
  /** Show a subtle native-styled Done bar above the open keyboard for 1-tap dismiss. Default: true */
  showDoneBar?: boolean;
  children: React.ReactNode;
}

const DONE_BAR_HEIGHT = 40;

/**
 * Smooth, cross-platform KeyboardAwareScrollView for iOS 26+, Android, and Web:
 * - Native iOS `automaticallyAdjustKeyboardInsets` + interactive swipe-down keyboard dismiss
 * - Animated bottom spacer driven by live keyboard height on iOS & Android
 * - Auto-scrolls whichever TextInput receives focus (1st, 2nd, 3rd, or multiline) cleanly into view
 *   above the keyboard so users can always see what they are typing
 * - Optional subtle 1-tap Done bar pinned smoothly above the keyboard on mobile
 */
export type KeyboardAwareScrollViewRef = React.ComponentRef<typeof ScrollView>;

export const KeyboardAwareScrollView = React.forwardRef<
  KeyboardAwareScrollViewRef,
  KeyboardAwareScrollViewProps
>(
  function KeyboardAwareScrollView(
    {
      extraScrollHeight = 108,
      extraBottomPadding = 48,
      enableAutoScroll = true,
      showDoneBar = true,
      onScroll,
      onTouchEnd,
      onContentSizeChange,
      style,
      contentContainerStyle,
      children,
      ...rest
    },
    forwardedRef
  ) {
    const theme = useAppTheme();
    const innerRef = useRef<KeyboardAwareScrollViewRef | null>(null);
    const scrollOffsetRef = useRef(0);
    const keyboardHeightRef = useRef(0);
    const lastFocusedRef = useRef<unknown>(null);
    const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const { height: windowHeight } = useWindowDimensions();
    const [kbVisible, setKbVisible] = useState(false);

    const spacerHeight = useSharedValue(0);
    const doneBarBottom = useSharedValue(0);

    const setScrollRef = useCallback(
      (node: KeyboardAwareScrollViewRef | null) => {
        innerRef.current = node;
        if (typeof forwardedRef === 'function') {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef]
    );

    const scrollFocusedInputIntoView = useCallback(
      (explicitKbHeight?: number) => {
        if (!enableAutoScroll || Platform.OS === 'web') return;
        const kbHeight = explicitKbHeight ?? keyboardHeightRef.current;
        if (kbHeight <= 0) return;

        const focused = TextInput.State.currentlyFocusedInput?.() as
          | {
              measureInWindow?: (
                cb: (x: number, y: number, w: number, h: number) => void
              ) => void;
            }
          | null
          | undefined;

        if (!focused || typeof focused.measureInWindow !== 'function') return;

        focused.measureInWindow((_x, y, _w, h) => {
          if (!Number.isFinite(y) || !Number.isFinite(h)) return;
          const inputBottom = y + h;
          const barOffset = showDoneBar ? DONE_BAR_HEIGHT : 0;
          const visibleBottom = windowHeight - kbHeight - barOffset - extraScrollHeight;

          if (inputBottom > visibleBottom) {
            const delta = inputBottom - visibleBottom;
            const targetY = Math.max(0, scrollOffsetRef.current + delta);
            innerRef.current?.scrollTo({ y: targetY, animated: true });
          } else if (y < 92 && scrollOffsetRef.current > 0) {
            const delta = 92 - y;
            const targetY = Math.max(0, scrollOffsetRef.current - delta);
            innerRef.current?.scrollTo({ y: targetY, animated: true });
          }
        });
      },
      [enableAutoScroll, extraScrollHeight, showDoneBar, windowHeight]
    );

    const triggerDelayedScroll = useCallback(
      (delay = 80, kbH?: number) => {
        if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
        scrollTimerRef.current = setTimeout(() => {
          scrollFocusedInputIntoView(kbH);
        }, delay);
      },
      [scrollFocusedInputIntoView]
    );

    useEffect(() => {
      if (Platform.OS === 'web') return;

      const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
      const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

      const onShow = (e: KeyboardEvent) => {
        const kbHeight = e.endCoordinates?.height ?? 0;
        const duration = Platform.OS === 'ios' ? Math.max(180, e.duration || 250) : 220;
        keyboardHeightRef.current = kbHeight;
        setKbVisible(kbHeight > 0);

        const barExtra = showDoneBar ? DONE_BAR_HEIGHT : 0;
        const targetSpacer =
          Platform.OS === 'ios'
            ? extraBottomPadding + barExtra
            : Math.max(0, kbHeight + extraBottomPadding + barExtra);

        spacerHeight.set(
          withTiming(targetSpacer, {
            duration,
            easing: Easing.out(Easing.cubic),
          })
        );
        doneBarBottom.set(
          withTiming(Platform.OS === 'ios' ? kbHeight : 0, {
            duration,
            easing: Easing.out(Easing.cubic),
          })
        );

        triggerDelayedScroll(Platform.OS === 'ios' ? 60 : 110, kbHeight);
      };

      const onHide = (e: KeyboardEvent) => {
        const duration = Platform.OS === 'ios' ? Math.max(160, e.duration || 220) : 180;
        keyboardHeightRef.current = 0;
        setKbVisible(false);
        spacerHeight.set(
          withTiming(0, {
            duration,
            easing: Easing.out(Easing.cubic),
          })
        );
        doneBarBottom.set(
          withTiming(0, {
            duration,
            easing: Easing.out(Easing.cubic),
          })
        );
      };

      const showSub = Keyboard.addListener(showEvent, onShow);
      const hideSub = Keyboard.addListener(hideEvent, onHide);
      const frameSub =
        Platform.OS === 'ios'
          ? Keyboard.addListener('keyboardWillChangeFrame', (e) => {
              const kbH = e.endCoordinates?.height ?? 0;
              if (kbH > 0) {
                keyboardHeightRef.current = kbH;
                doneBarBottom.set(
                  withTiming(kbH, {
                    duration: Math.max(160, e.duration || 200),
                    easing: Easing.out(Easing.cubic),
                  })
                );
                triggerDelayedScroll(70, kbH);
              }
            })
          : null;

      return () => {
        showSub.remove();
        hideSub.remove();
        frameSub?.remove();
        if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      };
    }, [doneBarBottom, extraBottomPadding, showDoneBar, spacerHeight, triggerDelayedScroll]);

    // Detect focus changes between Input #1 -> Input #2 -> Input #3 (tap OR keyboard "Next" key)
    // ONLY while the keyboard is open, and smoothly scroll the newly focused input above it.
    useEffect(() => {
      if (!kbVisible || !enableAutoScroll || Platform.OS === 'web') {
        lastFocusedRef.current = null;
        return;
      }
      lastFocusedRef.current = TextInput.State.currentlyFocusedInput?.() ?? null;
      const interval = setInterval(() => {
        const current = TextInput.State.currentlyFocusedInput?.() ?? null;
        if (current && current !== lastFocusedRef.current) {
          lastFocusedRef.current = current;
          scrollFocusedInputIntoView();
        }
      }, 180);
      return () => clearInterval(interval);
    }, [enableAutoScroll, kbVisible, scrollFocusedInputIntoView]);

    const animatedSpacerStyle = useAnimatedStyle(() => ({
      height: spacerHeight.get(),
    }));

    const doneBarAnimStyle = useAnimatedStyle(() => ({
      bottom: doneBarBottom.get(),
    }));

    const handleScroll = useCallback(
      (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
        onScroll?.(event);
      },
      [onScroll]
    );

    const handleTouchEnd = useCallback(
      (event: Parameters<NonNullable<ScrollViewProps['onTouchEnd']>>[0]) => {
        onTouchEnd?.(event);
        if (!enableAutoScroll || Platform.OS === 'web') return;
        if (keyboardHeightRef.current > 0) {
          triggerDelayedScroll(90);
        }
      },
      [enableAutoScroll, onTouchEnd, triggerDelayedScroll]
    );

    const handleContentSizeChange = useCallback(
      (w: number, h: number) => {
        onContentSizeChange?.(w, h);
        if (enableAutoScroll && Platform.OS !== 'web' && keyboardHeightRef.current > 0) {
          triggerDelayedScroll(60);
        }
      },
      [enableAutoScroll, onContentSizeChange, triggerDelayedScroll]
    );

    const scrollToFocused = useCallback(() => {
      if (keyboardHeightRef.current > 0) {
        triggerDelayedScroll(70);
      }
    }, [triggerDelayedScroll]);

    return (
      <KeyboardScrollContext.Provider value={{ scrollToFocused }}>
        <View style={styles.flex}>
          <ScrollView
            ref={setScrollRef}
            style={[styles.flex, style]}
            contentContainerStyle={contentContainerStyle}
            automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
            automaticallyAdjustsScrollIndicatorInsets={Platform.OS === 'ios'}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
            onScroll={handleScroll}
            onTouchEnd={handleTouchEnd}
            onContentSizeChange={handleContentSizeChange}
            {...rest}
          >
            {children}
            <Animated.View style={animatedSpacerStyle} pointerEvents="none" />
          </ScrollView>

          {showDoneBar && kbVisible && Platform.OS !== 'web' ? (
            <Animated.View
              style={[
                styles.doneBar,
                {
                  backgroundColor: theme.bgSurface,
                  borderTopColor: theme.border,
                },
                doneBarAnimStyle,
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss keyboard"
                onPress={() => Keyboard.dismiss()}
                hitSlop={8}
                style={styles.doneBtn}
              >
                <AppSymbol name="checkmark" size={14} color={theme.brandPrimary} weight="semibold" />
                <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                  Done
                </AppText>
              </Pressable>
            </Animated.View>
          ) : null}
        </View>
      </KeyboardScrollContext.Provider>
    );
  }
);

/**
 * Smooth bottom spacer for screens with a fixed bottom input composer (e.g. Chat, Ticket Reply).
 * Lifts the composer cleanly above the keyboard on both iOS and Android.
 */
export function KeyboardInsetSpacer({ extra = 0 }: { extra?: number }) {
  const height = useSharedValue(0);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const kbH = e.endCoordinates?.height ?? 0;
      const duration = Platform.OS === 'ios' ? Math.max(180, e.duration || 250) : 200;
      height.set(
        withTiming(Math.max(0, kbH + extra), {
          duration,
          easing: Easing.out(Easing.cubic),
        })
      );
    });

    const hideSub = Keyboard.addListener(hideEvent, (e) => {
      const duration = Platform.OS === 'ios' ? Math.max(160, e.duration || 220) : 180;
      height.set(withTiming(0, { duration, easing: Easing.out(Easing.cubic) }));
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [extra, height]);

  const animStyle = useAnimatedStyle(() => ({
    height: height.get(),
  }));

  return <Animated.View style={animStyle} pointerEvents="none" />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  doneBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: DONE_BAR_HEIGHT,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  doneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
});
