import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Href, Stack, useRouter } from 'expo-router';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { LiquidScrollView, SpringPressable } from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { EmptyState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { showFloatingNotice } from '@/store/floating-dock-store';
import {
  DEFAULT_PEEK_TAB_ORDER,
  usePeekGestureStore,
} from '@/store/peek-gesture-store';
import { concentricRadius, PeekGlassTokens, Radius } from '@/theme/tokens';
import { triggerPeekTaptic } from '@/utils/peek-taptic';

const PEEK_GESTURE_TIPS: ReadonlyArray<{
  num: string;
  title: string;
  detail: string;
  symbol: AppSymbolName;
}> = [
  {
    num: '01',
    title: 'Drop to Save',
    detail: 'Hold & drag any Home feed card onto the Saved tab to bookmark it in place.',
    symbol: 'bookmark',
  },
  {
    num: '02',
    title: 'Park a Draft',
    detail: 'Drag the Quick Dispatch composer down onto Inbox to fold it into a blue pen badge.',
    symbol: 'pencil',
  },
  {
    num: '03',
    title: 'Scroll Rewind',
    detail: 'Retap active Home to spring to the top; tap again or use the Return pill to jump back.',
    symbol: 'arrow.uturn.backward',
  },
  {
    num: '04',
    title: 'Next Unread Hop',
    detail: 'Retap active Inbox to glide straight to the next pending request or alert.',
    symbol: 'tray',
  },
  {
    num: '05',
    title: 'Hold to Reorder',
    detail: 'Long-press any tab (320ms) to lift it out of the capsule and slide to reorder.',
    symbol: 'arrow.up.arrow.down',
  },
  {
    num: '06',
    title: 'Tab History Fan',
    detail: 'Pull upward on your active tab to fan recently visited screens in a 3D glass deck.',
    symbol: 'safari',
  },
  {
    num: '07',
    title: 'Pull to Peek',
    detail: 'Drag upward from Inbox (< 45%) to preview live requests over the receding canvas.',
    symbol: 'eye',
  },
  {
    num: '08',
    title: 'Split-Screen Drop',
    detail: 'Pull Inbox past the blue 50% detent line to lock both panes and drop cards into a reply.',
    symbol: 'rectangle.split.1x2',
  },
];

export default function SavedTabScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const savedItems = usePeekGestureStore((s) => s.savedItems);
  const removeSavedItem = usePeekGestureStore((s) => s.removeSavedItem);
  const tabOrder = usePeekGestureStore((s) => s.tabOrder);
  const resetTabOrder = usePeekGestureStore((s) => s.resetTabOrder);
  const openDraftComposer = usePeekGestureStore((s) => s.openDraftComposer);
  const openSplitScreenDirect = usePeekGestureStore((s) => s.openSplitScreenDirect);
  const openHistoryFan = usePeekGestureStore((s) => s.openHistoryFan);

  const isCustomOrder = tabOrder.some((t, i) => t !== DEFAULT_PEEK_TAB_ORDER[i]);

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: 'Saved' }} />

      <LiquidScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <OfflineBanner />

        {/* Summary Header Card */}
        <AppCard padding={16} style={styles.heroCard}>
          <View style={styles.heroRow}>
            <View
              style={[
                styles.heroIcon,
                {
                  backgroundColor:
                    theme.mode === 'dark'
                      ? PeekGlassTokens.cobaltSoftDark
                      : PeekGlassTokens.cobaltSoftLight,
                },
              ]}
            >
              <AppSymbol name="bookmark" size={22} color={PeekGlassTokens.cobalt} filled />
            </View>
            <View style={styles.flex}>
              <AppText variant="h2" color={theme.textPrimary}>
                Saved Workspace
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                {savedItems.length === 0
                  ? 'Drag Home announcements, holidays, or shift cards onto Saved.'
                  : `${savedItems.length} pinned ${savedItems.length === 1 ? 'item' : 'items'} ready for instant access.`}
              </AppText>
            </View>
            <AppBadge label={`${savedItems.length}`} tone="info" />
          </View>

          {/* One-tap PEEK gesture launchpad */}
          <View style={styles.quickActionRow}>
            <SpringPressable
              testID="saved-try-draft-btn"
              onPress={() => openDraftComposer('HR & Team Inbox')}
              style={[styles.quickChip, { backgroundColor: theme.bgSurfaceAlt }]}
            >
              <AppSymbol name="pencil" size={14} color={PeekGlassTokens.cobalt} weight="semibold" />
              <AppText variant="captionSemiBold" color={theme.textPrimary}>
                Quick Draft
              </AppText>
            </SpringPressable>

            <SpringPressable
              testID="saved-try-split-btn"
              onPress={() => openSplitScreenDirect()}
              style={[styles.quickChip, { backgroundColor: theme.bgSurfaceAlt }]}
            >
              <AppSymbol
                name="rectangle.split.1x2"
                size={14}
                color={PeekGlassTokens.cobalt}
                weight="semibold"
              />
              <AppText variant="captionSemiBold" color={theme.textPrimary}>
                Split Inbox
              </AppText>
            </SpringPressable>

            <SpringPressable
              testID="saved-try-history-btn"
              onPress={() => openHistoryFan('apps')}
              style={[styles.quickChip, { backgroundColor: theme.bgSurfaceAlt }]}
            >
              <AppSymbol name="safari" size={14} color={PeekGlassTokens.cobalt} weight="semibold" />
              <AppText variant="captionSemiBold" color={theme.textPrimary}>
                History Fan
              </AppText>
            </SpringPressable>
          </View>
        </AppCard>

        {/* Saved Bookmarks List */}
        {savedItems.length === 0 ? (
          <EmptyState
            illustration="assignments"
            title="Nothing Saved Yet"
            message="Hold and drag any announcement, holiday, or card from Home straight onto the Saved tab to pin it here without leaving Home."
            actionLabel="Go to Home"
            onAction={() => router.navigate('/(tabs)/home' as Href)}
          />
        ) : (
          <GroupedSection header={`Pinned Items (${savedItems.length})`} disableViewToggle>
            {savedItems.map((item, idx, arr) => (
              <GroupedRow
                key={item.id}
                title={item.title}
                subtitle={`${item.category} · ${item.subtitle}`}
                leading={
                  <View style={[styles.itemIcon, { backgroundColor: theme.bgInfoSoft }]}>
                    <AppSymbol name={item.symbol} size={18} color={theme.accentInfo} weight="semibold" />
                  </View>
                }
                trailing={
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${item.title} from Saved`}
                    onPress={() => {
                      removeSavedItem(item.id);
                      showFloatingNotice({
                        title: 'Removed from Saved',
                        message: item.title,
                        tone: 'info',
                      });
                    }}
                    style={styles.removeBtn}
                  >
                    <AppSymbol name="trash" size={16} color={theme.danger} />
                  </Pressable>
                }
                onPress={
                  item.route
                    ? () => {
                        triggerPeekTaptic('tap');
                        router.push(item.route as Href);
                      }
                    : undefined
                }
                showChevron={Boolean(item.route)}
                isLast={idx === arr.length - 1}
              />
            ))}
          </GroupedSection>
        )}

        {/* Tab Bar Order Reset Banner if user reordered tabs via #5 */}
        {isCustomOrder ? (
          <AppCard padding={14} style={styles.orderCard}>
            <View style={styles.orderRow}>
              <View style={styles.flex}>
                <AppText variant="bodySemiBold" color={theme.textPrimary}>
                  Custom Tab Bar Order Active
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  {tabOrder.map((t) => t.toUpperCase()).join(' · ')}
                </AppText>
              </View>
              <SpringPressable
                onPress={() => {
                  resetTabOrder();
                  showFloatingNotice({
                    title: 'Tab Order Restored',
                    message: 'Reset to default PEEK capsule order.',
                    tone: 'info',
                  });
                }}
                style={[styles.resetBtn, { backgroundColor: theme.bgInfoSoft }]}
              >
                <AppText variant="captionSemiBold" color={theme.accentInfo}>
                  Reset
                </AppText>
              </SpringPressable>
            </View>
          </AppCard>
        ) : null}

        {/* Eight Tab Gestures Reference */}
        <GroupedSection header="Eight Tab Gestures (PEEK)" disableViewToggle>
          {PEEK_GESTURE_TIPS.map((tip, idx, arr) => (
            <GroupedRow
              key={tip.num}
              title={`${tip.num} · ${tip.title}`}
              subtitle={tip.detail}
              leading={
                <View style={[styles.itemIcon, { backgroundColor: theme.bgSurfaceAlt }]}>
                  <AppSymbol name={tip.symbol} size={17} color={PeekGlassTokens.cobalt} weight="semibold" />
                </View>
              }
              isLast={idx === arr.length - 1}
            />
          ))}
        </GroupedSection>
      </LiquidScrollView>
      <LiquidGlassBackdrop />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 112,
    gap: 16,
  },
  heroCard: {
    gap: 14,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroIcon: {
    width: 46,
    height: 46,
    borderRadius: concentricRadius(Radius.xl, 16),
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  itemIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderCard: {
    gap: 8,
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  resetBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
