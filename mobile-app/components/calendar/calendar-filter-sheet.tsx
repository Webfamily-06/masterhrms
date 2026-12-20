import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';
import { getSelectableTimeZones, resolveDeviceTimeZone } from '@/utils/calendar';
import { impactLight } from '@/utils/haptics';
import {
  type CalendarFilterState,
  type CalendarParticipantFilter,
  type CalendarSourceFilter,
  type CalendarStatusFilter,
  type CalendarVisibilityFilter,
  INITIAL_CALENDAR_FILTERS,
} from './calendar-types';

interface CalendarFilterModalProps {
  visible: boolean;
  filters: CalendarFilterState;
  availableCategories: string[];
  onChange: (next: CalendarFilterState) => void;
  onClose: () => void;
}

const STATUS_OPTIONS: { value: CalendarStatusFilter; label: string }[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'tentative', label: 'Tentative' },
  { value: 'cancelled', label: 'Cancelled' },
];

const VISIBILITY_OPTIONS: { value: CalendarVisibilityFilter; label: string }[] = [
  { value: 'all', label: 'All Visibility' },
  { value: 'private', label: 'Private' },
  { value: 'team', label: 'Team' },
  { value: 'organization', label: 'Organization' },
];

const PARTICIPANT_OPTIONS: { value: CalendarParticipantFilter; label: string }[] = [
  { value: 'all', label: 'Everyone' },
  { value: 'organized', label: 'My Created' },
  { value: 'invited', label: 'Invited / Shared' },
];

const SOURCE_OPTIONS: { value: CalendarSourceFilter; label: string }[] = [
  { value: 'all', label: 'All Sources' },
  { value: 'calendar', label: 'Calendar' },
  { value: 'meeting', label: 'Meetings' },
  { value: 'holiday', label: 'Holidays' },
  { value: 'leave', label: 'Leave & PTO' },
  { value: 'interview', label: 'Interviews' },
  { value: 'training', label: 'Training' },
  { value: 'birthday', label: 'Birthdays' },
  { value: 'anniversary', label: 'Anniversaries' },
];

export function CalendarFilterModal({
  visible,
  filters,
  availableCategories,
  onChange,
  onClose,
}: CalendarFilterModalProps) {
  const theme = useAppTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={[styles.backdrop, { backgroundColor: theme.scrim }]} onPress={onClose}>
        <Pressable
          style={[
            styles.sheet,
            { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.sheetHeader}>
            <View style={styles.sheetTitleRow}>
              <AppSymbol name="slider.horizontal.3" size={18} color={theme.brandPrimary} />
              <AppText variant="cardTitle">Calendar Filters</AppText>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close filters"
              hitSlop={8}
            >
              <AppSymbol name="xmark.circle.fill" size={22} color={theme.textMuted} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollBody}>
            <AppText variant="captionSemiBold" color={theme.textMuted} style={styles.groupLabel}>
              EVENT STATUS
            </AppText>
            <View style={styles.chipWrap}>
              {STATUS_OPTIONS.map((opt) => {
                const active = filters.status === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => {
                      void impactLight();
                      onChange({ ...filters, status: opt.value });
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.bgBrandSoft : theme.bgSurfaceAlt,
                        borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.brandPrimary : theme.textSecondary}
                    >
                      {opt.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            <AppText variant="captionSemiBold" color={theme.textMuted} style={styles.groupLabel}>
              PARTICIPATION
            </AppText>
            <View style={styles.chipWrap}>
              {PARTICIPANT_OPTIONS.map((opt) => {
                const active = filters.participant === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => {
                      void impactLight();
                      onChange({ ...filters, participant: opt.value });
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.bgBrandSoft : theme.bgSurfaceAlt,
                        borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.brandPrimary : theme.textSecondary}
                    >
                      {opt.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            <AppText variant="captionSemiBold" color={theme.textMuted} style={styles.groupLabel}>
              VISIBILITY
            </AppText>
            <View style={styles.chipWrap}>
              {VISIBILITY_OPTIONS.map((opt) => {
                const active = filters.visibility === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => {
                      void impactLight();
                      onChange({ ...filters, visibility: opt.value });
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.bgBrandSoft : theme.bgSurfaceAlt,
                        borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.brandPrimary : theme.textSecondary}
                    >
                      {opt.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            <AppText variant="captionSemiBold" color={theme.textMuted} style={styles.groupLabel}>
              SOURCE MODULE
            </AppText>
            <View style={styles.chipWrap}>
              {SOURCE_OPTIONS.map((opt) => {
                const active = filters.source === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => {
                      void impactLight();
                      onChange({ ...filters, source: opt.value });
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.bgBrandSoft : theme.bgSurfaceAlt,
                        borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.brandPrimary : theme.textSecondary}
                    >
                      {opt.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            <AppText variant="captionSemiBold" color={theme.textMuted} style={styles.groupLabel}>
              CATEGORY
            </AppText>
            <View style={styles.chipWrap}>
              {['all', ...availableCategories].map((cat) => {
                const active = filters.category.toLowerCase() === cat.toLowerCase();
                return (
                  <Pressable
                    key={cat}
                    onPress={() => {
                      void impactLight();
                      onChange({ ...filters, category: cat });
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.bgBrandSoft : theme.bgSurfaceAlt,
                        borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.brandPrimary : theme.textSecondary}
                    >
                      {cat === 'all' ? 'All Categories' : cat}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <View style={[styles.footerRow, { borderTopColor: theme.borderSubtle }]}>
            <AppButton
              label="Reset All"
              variant="outline"
              onPress={() => {
                onChange(INITIAL_CALENDAR_FILTERS);
              }}
              style={styles.footerBtn}
            />
            <AppButton label="Done" variant="primary" onPress={onClose} style={styles.footerBtn} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

interface CalendarTimeZoneModalProps {
  visible: boolean;
  value: string;
  tenantTimeZone?: string | null;
  title?: string;
  onSelect: (ianaTimeZone: string) => void;
  onClose: () => void;
}

export function CalendarTimeZoneModal({
  visible,
  value,
  tenantTimeZone,
  title = 'Select Timezone',
  onSelect,
  onClose,
}: CalendarTimeZoneModalProps) {
  const theme = useAppTheme();
  const [search, setSearch] = useState('');
  const deviceTz = useMemo(() => resolveDeviceTimeZone(), []);

  const options = useMemo(
    () => getSelectableTimeZones(value, tenantTimeZone, deviceTz),
    [value, tenantTimeZone, deviceTz]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) => opt.value.toLowerCase().includes(q) || opt.label.toLowerCase().includes(q)
    );
  }, [options, search]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={[styles.backdrop, { backgroundColor: theme.scrim }]} onPress={onClose}>
        <Pressable
          style={[
            styles.sheet,
            { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.sheetHeader}>
            <View style={styles.sheetTitleRow}>
              <AppSymbol name="globe" size={18} color={theme.brandPrimary} />
              <AppText variant="cardTitle">{title}</AppText>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close timezone selector"
              hitSlop={8}
            >
              <AppSymbol name="xmark.circle.fill" size={22} color={theme.textMuted} />
            </Pressable>
          </View>

          <View style={styles.quickTzRow}>
            <Pressable
              onPress={() => {
                onSelect(deviceTz);
                onClose();
              }}
              style={[
                styles.quickTzChip,
                { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle },
              ]}
            >
              <AppText variant="captionSemiBold" color={theme.textPrimary}>
                Device ({deviceTz})
              </AppText>
            </Pressable>
            {tenantTimeZone ? (
              <Pressable
                onPress={() => {
                  onSelect(tenantTimeZone);
                  onClose();
                }}
                style={[
                  styles.quickTzChip,
                  { backgroundColor: theme.bgBrandSoft, borderColor: theme.brandPrimary },
                ]}
              >
                <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                  Workspace ({tenantTimeZone})
                </AppText>
              </Pressable>
            ) : null}
          </View>

          <View
            style={[
              styles.searchBox,
              { backgroundColor: theme.bgCanvas, borderColor: theme.border },
            ]}
          >
            <AppSymbol name="magnifyingglass" size={16} color={theme.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search IANA timezone (e.g. America/New_York)..."
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.searchInput, { color: theme.textPrimary }]}
            />
          </View>

          <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollBody}>
            {filtered.map((opt) => {
              const selected = opt.value === value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    void impactLight();
                    onSelect(opt.value);
                    onClose();
                  }}
                  style={[
                    styles.tzRow,
                    {
                      backgroundColor: selected ? theme.bgBrandSoft : 'transparent',
                      borderBottomColor: theme.borderSubtle,
                    },
                  ]}
                >
                  <View style={styles.tzCopy}>
                    <AppText
                      variant="bodySemiBold"
                      color={selected ? theme.brandPrimary : theme.textPrimary}
                    >
                      {opt.label}
                    </AppText>
                    <AppText variant="caption" color={theme.textMuted}>
                      {opt.value}
                    </AppText>
                  </View>
                  {selected ? (
                    <AppSymbol name="checkmark.circle.fill" size={18} color={theme.brandPrimary} />
                  ) : null}
                </Pressable>
              );
            })}
            {filtered.length === 0 ? (
              <AppText
                variant="caption"
                color={theme.textMuted}
                style={{ textAlign: 'center', paddingVertical: 20 }}
              >
                No matching IANA timezone found.
              </AppText>
            ) : null}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '84%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scrollBody: {
    maxHeight: 420,
  },
  groupLabel: {
    marginTop: 12,
    marginBottom: 8,
    letterSpacing: 0.6,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 14,
    marginTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerBtn: {
    flex: 1,
  },
  quickTzRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  quickTzChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: Radius.lg,
    paddingHorizontal: 12,
    minHeight: 42,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 8,
  },
  tzRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
  },
  tzCopy: {
    flex: 1,
    gap: 2,
    paddingRight: 10,
  },
});
