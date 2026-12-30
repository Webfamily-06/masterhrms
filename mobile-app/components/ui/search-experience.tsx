import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { SpringPressable } from '@/components/ui/motion-primitives';
import {
  addRecentSearch,
  buildScopedRecentSearchKey,
  removeRecentSearch,
  resolveSearchViewState,
  splitPrefixHighlight,
  type SearchViewState,
} from '@/components/ui/search-experience-helpers';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, FontFamily, LightTheme, Radius } from '@/theme/tokens';
import { impactLight, selectionTick } from '@/utils/haptics';

export {
  addRecentSearch,
  buildScopedRecentSearchKey,
  removeRecentSearch,
  resolveSearchViewState,
  splitPrefixHighlight,
};
export type { SearchViewState };

export interface SearchSuggestionItem {
  id: string;
  label: string;
  subtitle?: string;
  icon?: AppSymbolName;
}

export interface SearchExperienceProps {
  /** Logical scope for persisted recent search history (e.g., "tasks", "directory", "global"). */
  scope: string;
  tenantId?: string | null;
  query: string;
  onQueryChange: (next: string) => void;
  placeholder?: string;
  suggestions?: readonly SearchSuggestionItem[];
  onSelectSuggestion?: (item: SearchSuggestionItem) => void;
  resultCount: number;
  renderResults: () => React.ReactNode;
  onPressFilter?: () => void;
  activeFilterCount?: number;
  emptyTitle?: string;
  emptySubtitle?: string;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Reusable 4-State Search Experience modeled on Task/ reference flows:
 * 1. Default: Recent Searches (up to 8) with individual remove × and "Clear All"
 * 2. Typing Mode: Live prefix-highlighted autocomplete rows
 * 3. Search Result: Result count banner + filter trigger + virtualized results
 * 4. Empty Result: Clean empty view with quick reset button
 */
export function SearchExperience({
  scope,
  tenantId,
  query,
  onQueryChange,
  placeholder = 'Search…',
  suggestions = [],
  onSelectSuggestion,
  resultCount,
  renderResults,
  onPressFilter,
  activeFilterCount = 0,
  emptyTitle = 'No matching results found',
  emptySubtitle = 'Try adjusting your keywords or clearing active filters.',
  autoFocus = false,
  style,
  testID,
}: SearchExperienceProps) {
  const theme = useAppTheme();
  const resolved = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const storageKey = useMemo(
    () => buildScopedRecentSearchKey(scope, tenantId),
    [scope, tenantId]
  );

  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(storageKey)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setRecentSearches(parsed.filter((v): v is string => typeof v === 'string').slice(0, 8));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [storageKey]);

  const persistRecents = useCallback(
    (next: string[]) => {
      setRecentSearches(next);
      void AsyncStorage.setItem(storageKey, JSON.stringify(next)).catch(() => {});
    },
    [storageKey]
  );

  const commitQuery = useCallback(
    (term: string) => {
      const trimmed = term.trim();
      onQueryChange(trimmed);
      setSubmitted(true);
      if (trimmed) {
        persistRecents(addRecentSearch(recentSearches, trimmed));
      }
    },
    [onQueryChange, persistRecents, recentSearches]
  );

  const handleChangeText = useCallback(
    (next: string) => {
      setSubmitted(false);
      onQueryChange(next);
    },
    [onQueryChange]
  );

  const handleClear = useCallback(() => {
    setSubmitted(false);
    onQueryChange('');
  }, [onQueryChange]);

  const viewState = resolveSearchViewState({
    query,
    isSubmitted: submitted,
    resultCount,
    suggestionCount: suggestions.length,
  });

  return (
    <View testID={testID} style={[styles.container, style]}>
      {/* Search Input + Optional Filter Button Row */}
      <View style={styles.searchRow}>
        <View style={styles.inputFlex}>
          <AppInput
            variant="search"
            value={query}
            onChangeText={handleChangeText}
            onClear={handleClear}
            onSubmitEditing={() => commitQuery(query)}
            returnKeyType="search"
            placeholder={placeholder}
            autoFocus={autoFocus}
            clearable
          />
        </View>

        {onPressFilter ? (
          <SpringPressable
            accessibilityRole="button"
            accessibilityLabel={
              activeFilterCount > 0 ? `Filters, ${activeFilterCount} active` : 'Open filters'
            }
            onPress={() => {
              impactLight();
              onPressFilter();
            }}
            style={[
              styles.filterBtn,
              {
                backgroundColor:
                  activeFilterCount > 0 ? resolved.bgBrandSoft : resolved.bgSurface,
                borderColor: activeFilterCount > 0 ? resolved.brandPrimary : resolved.border,
              },
            ]}
          >
            <AppSymbol
              name="slider.horizontal.3"
              size={18}
              color={activeFilterCount > 0 ? resolved.brandPrimary : resolved.icon}
              weight="semibold"
            />
            {activeFilterCount > 0 ? (
              <View style={[styles.filterDot, { backgroundColor: resolved.brandPrimary }]}>
                <Text style={[styles.filterDotText, { color: resolved.textOnBrand }]}>
                  {String(activeFilterCount)}
                </Text>
              </View>
            ) : null}
          </SpringPressable>
        ) : null}
      </View>

      {/* State 1: Default — Recent Search History */}
      {viewState === 'default' ? (
        <View style={styles.section}>
          {recentSearches.length > 0 ? (
            <>
              <View style={styles.sectionHeader}>
                <AppText variant="cardTitle" color={theme.textPrimary}>
                  Recent Searches
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear all recent searches"
                  onPress={() => {
                    selectionTick();
                    persistRecents([]);
                  }}
                  style={styles.clearAllBtn}
                >
                  <AppText variant="captionSemiBold" color={resolved.danger}>
                    Clear All
                  </AppText>
                </Pressable>
              </View>

              <View
                style={[
                  styles.listCard,
                  { backgroundColor: resolved.bgSurface, borderColor: resolved.borderSubtle },
                ]}
              >
                {recentSearches.map((term, idx) => (
                  <View
                    key={term}
                    style={[
                      styles.recentRow,
                      idx > 0
                        ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: resolved.borderSubtle }
                        : null,
                    ]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Search ${term}`}
                      onPress={() => {
                        selectionTick();
                        commitQuery(term);
                      }}
                      style={styles.recentMain}
                    >
                      <AppSymbol name="clock" size={16} color={resolved.textMuted} />
                      <AppText variant="body" color={theme.textPrimary} numberOfLines={1} style={styles.flexOne}>
                        {term}
                      </AppText>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${term} from recent searches`}
                      onPress={() => {
                        selectionTick();
                        persistRecents(removeRecentSearch(recentSearches, term));
                      }}
                      style={styles.rowRemoveBtn}
                    >
                      <AppSymbol name="xmark" size={15} color={resolved.textMuted} weight="semibold" />
                    </Pressable>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <View style={styles.idlePrompt}>
              <AppSymbol name="magnifyingglass" size={26} color={resolved.textMuted} />
              <AppText variant="caption" color={theme.textSecondary} style={styles.centerText}>
                Start typing to search or pick from your recent queries.
              </AppText>
            </View>
          )}
        </View>
      ) : null}

      {/* State 2: Typing Mode — Bold Prefix-Matched Suggestions */}
      {viewState === 'typing' ? (
        <View
          style={[
            styles.listCard,
            { backgroundColor: resolved.bgSurface, borderColor: resolved.borderSubtle },
          ]}
        >
          {suggestions.slice(0, 8).map((item, idx) => {
            const parts = splitPrefixHighlight(item.label, query);
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                onPress={() => {
                  selectionTick();
                  if (onSelectSuggestion) {
                    persistRecents(addRecentSearch(recentSearches, item.label));
                    onSelectSuggestion(item);
                  } else {
                    commitQuery(item.label);
                  }
                }}
                style={({ pressed }) => [
                  styles.suggestionRow,
                  idx > 0
                    ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: resolved.borderSubtle }
                    : null,
                  pressed ? { backgroundColor: resolved.bgSurfaceAlt } : null,
                ]}
              >
                <AppSymbol
                  name={item.icon ?? 'magnifyingglass'}
                  size={16}
                  color={resolved.brandPrimary}
                />
                <View style={styles.flexOne}>
                  <Text numberOfLines={1} style={[styles.suggestionText, { color: resolved.textSecondary }]}>
                    {parts.before}
                    {parts.match ? (
                      <Text style={[styles.suggestionMatch, { color: resolved.textPrimary }]}>
                        {parts.match}
                      </Text>
                    ) : null}
                    {parts.after}
                  </Text>
                  {item.subtitle ? (
                    <AppText variant="caption" color={theme.textMuted} numberOfLines={1}>
                      {item.subtitle}
                    </AppText>
                  ) : null}
                </View>
                <AppSymbol name="arrow.up.right" size={14} color={resolved.textMuted} />
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* State 3: Search Results */}
      {viewState === 'results' ? (
        <View style={styles.resultsWrap}>
          <View style={styles.resultMetaRow}>
            <AppText variant="captionSemiBold" color={theme.textSecondary} tabular>
              {resultCount === 1 ? '1 result' : `${resultCount} results`}
            </AppText>
          </View>
          {renderResults()}
        </View>
      ) : null}

      {/* State 4: Empty Result */}
      {viewState === 'empty' ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: resolved.bgSurface, borderColor: resolved.borderSubtle },
          ]}
        >
          <View style={[styles.emptyIconCircle, { backgroundColor: resolved.bgSurfaceAlt }]}>
            <AppSymbol name="magnifyingglass" size={26} color={resolved.textMuted} />
          </View>
          <AppText variant="cardTitle" color={theme.textPrimary} style={styles.centerText}>
            {emptyTitle}
          </AppText>
          <AppText variant="caption" color={theme.textSecondary} style={styles.centerText}>
            {emptySubtitle}
          </AppText>
          <SpringPressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={handleClear}
            style={[styles.resetBtn, { backgroundColor: resolved.bgBrandSoft }]}
          >
            <AppText variant="captionSemiBold" color={resolved.brandPrimary}>
              Clear Search
            </AppText>
          </SpringPressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: 14,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inputFlex: {
    flex: 1,
  },
  filterBtn: {
    width: 48,
    height: 48,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterDotText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
  },
  section: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  clearAllBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  listCard: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  recentRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    paddingRight: 4,
  },
  recentMain: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowRemoveBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  suggestionText: {
    fontFamily: FontFamily.regular,
    fontSize: 16,
    lineHeight: 22,
  },
  suggestionMatch: {
    fontFamily: FontFamily.bold,
  },
  resultsWrap: {
    flex: 1,
    gap: 10,
  },
  resultMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  idlePrompt: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    gap: 8,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetBtn: {
    marginTop: 6,
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: {
    flex: 1,
  },
  centerText: {
    textAlign: 'center',
  },
});
