import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Award,
  BellRing,
  BookOpen,
  Briefcase,
  CalendarDays,
  Camera,
  CheckSquare,
  Clock,
  CreditCard,
  FileText,
  FolderLock,
  Globe,
  Laptop,
  LifeBuoy,
  ListTodo,
  MessageSquare,
  Receipt,
  Search,
  ShieldAlert,
  Sparkles,
  Target,
  Users,
  Wallet,
} from 'lucide-react-native';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';

export default function AppsHubScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const [query, setQuery] = useState('');

  // 5 Required Quick Productivity Buttons inside Footer -> Apps
  const quickFiveApps = useMemo(
    () => [
      { key: 'chat', label: 'Chat', route: '/apps/chat', Icon: MessageSquare, bg: theme.bgInfoSoft, fg: theme.accentInfo },
      { key: 'calendar', label: 'Calendar', route: '/apps/calendar', Icon: CalendarDays, bg: theme.bgBrandSoft, fg: theme.brandPrimary },
      { key: 'task', label: 'Task', route: '/apps/tasks', Icon: CheckSquare, bg: theme.bgVioletSoft, fg: theme.accentViolet },
      { key: 'reminder', label: 'Reminder', route: '/apps/reminders', Icon: BellRing, bg: theme.bgWarningSoft, fg: theme.warning },
      { key: 'todo', label: 'To-Do', route: '/apps/todo', Icon: ListTodo, bg: theme.bgSuccessSoft, fg: theme.success },
    ],
    [theme]
  );

  const categories = useMemo(
    () => [
      {
        title: 'Attendance & Shifts',
        items: [
          { label: 'Smart Selfie Punch', route: '/ess/smart-punch', Icon: Camera, bg: theme.bgBrandSoft, fg: theme.brandPrimary },
          { label: 'Timesheet & Logs', route: '/ess/timesheet', Icon: Clock, bg: theme.bgInfoSoft, fg: theme.accentInfo },
          { label: 'Leave Management', route: '/ess/leave', Icon: CalendarDays, bg: theme.bgSuccessSoft, fg: theme.success },
        ],
      },
      {
        title: 'Payroll, Tax & Benefits',
        items: [
          { label: 'Payslips & Salary', route: '/ess/payroll', Icon: CreditCard, bg: theme.bgInfoSoft, fg: theme.accentInfo },
          { label: 'Earned Wage (EWA)', route: '/ess/ewa', Icon: Wallet, bg: theme.bgVioletSoft, fg: theme.accentViolet },
          { label: 'Expenses & Loans', route: '/ess/expenses', Icon: Receipt, bg: theme.bgWarningSoft, fg: theme.warning },
        ],
      },
      {
        title: 'Performance, Learning & Careers',
        items: [
          { label: 'OKRs & Appraisals', route: '/ess/performance', Icon: Target, bg: theme.bgBrandSoft, fg: theme.brandPrimary },
          { label: 'Training & LMS', route: '/ess/training', Icon: BookOpen, bg: theme.bgInfoSoft, fg: theme.accentInfo },
          { label: 'Careers & Awards', route: '/ess/lifecycle', Icon: Award, bg: theme.bgSuccessSoft, fg: theme.success },
        ],
      },
      {
        title: 'Assets, Documents & Support',
        items: [
          { label: 'My Assets', route: '/ess/assets', Icon: Laptop, bg: theme.bgInfoSoft, fg: theme.accentInfo },
          { label: 'Documents & Files', route: '/ess/documents', Icon: FolderLock, bg: theme.bgBrandSoft, fg: theme.brandPrimary },
          { label: 'People & Kudos', route: '/ess/people', Icon: Users, bg: theme.bgVioletSoft, fg: theme.accentViolet },
          { label: 'Helpdesk & POSH', route: '/ess/support', Icon: LifeBuoy, bg: theme.bgDangerSoft, fg: theme.danger },
          { label: 'Worker Mode (6 Lang)', route: '/ess/vernacular', Icon: Globe, bg: theme.bgSuccessSoft, fg: theme.success },
          { label: 'Internal Jobs', route: '/ess/recruitment', Icon: Briefcase, bg: theme.bgWarningSoft, fg: theme.warning },
          { label: 'Policies & Contracts', route: '/ess/documents', Icon: FileText, bg: theme.bgInfoSoft, fg: theme.accentInfo },
          { label: 'POSH Safe Space', route: '/ess/support', Icon: ShieldAlert, bg: theme.bgDangerSoft, fg: theme.danger },
          { label: 'Peer Kudos', route: '/ess/people', Icon: Sparkles, bg: theme.bgBrandSoft, fg: theme.brandPrimary },
        ],
      },
    ],
    [theme]
  );

  const normalized = query.trim().toLowerCase();

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <OfflineBanner />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate="normal"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.header}>
          <View>
            <AppText variant="h1">Workspace Apps</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              5 Quick Productivity Tools + Employee Portal Modules
            </AppText>
          </View>
          <AppBadge label="ESS" tone="info" />
        </View>

        <View
          style={[
            styles.searchBar,
            { backgroundColor: theme.bgSurface, borderColor: theme.border },
          ]}
        >
          <Search size={18} color={theme.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search Chat, Calendar, Task, Payslips, EWA..."
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.textPrimary }]}
          />
        </View>

        {/* Pinned 5-Button Productivity Dock */}
        <AppCard padding={16} elevated style={styles.dockCard}>
          <View style={styles.dockHeader}>
            <AppText variant="cardTitle">Quick Productivity Hub (5 Apps)</AppText>
            <AppBadge label="Daily Tools" tone="brand" />
          </View>
          <View style={styles.dockRow}>
            {quickFiveApps.map(({ key, label, route, Icon, bg, fg }) => (
              <Pressable
                key={key}
                testID={`apps-quick-${key}`}
                onPress={() => router.push(route as never)}
                style={styles.dockItem}
              >
                <View style={[styles.dockIconWrap, { backgroundColor: bg }]}>
                  <Icon size={22} color={fg} />
                </View>
                <AppText variant="captionSemiBold" numberOfLines={1}>
                  {label}
                </AppText>
              </Pressable>
            ))}
          </View>
        </AppCard>

        {categories.map((cat) => {
          const filtered = normalized
            ? cat.items.filter((it) => it.label.toLowerCase().includes(normalized))
            : cat.items;
          if (filtered.length === 0) return null;
          return (
            <View key={cat.title} style={styles.catSection}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                {cat.title.toUpperCase()}
              </AppText>
              <View style={styles.grid}>
                {filtered.map((item) => (
                  <Pressable
                    key={item.label}
                    onPress={() => router.push(item.route as never)}
                    style={[
                      styles.gridTile,
                      { backgroundColor: theme.bgSurface, borderColor: theme.border },
                    ]}
                  >
                    <View style={[styles.tileIcon, { backgroundColor: item.bg }]}>
                      <item.Icon size={20} color={item.fg} />
                    </View>
                    <AppText variant="captionSemiBold" numberOfLines={2}>
                      {item.label}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  searchBar: {
    height: 46,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    height: '100%',
  },
  dockCard: {
    gap: 14,
    borderRadius: Radius.xl,
  },
  dockHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dockRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dockItem: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  dockIconWrap: {
    width: 52,
    height: 52,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catSection: {
    gap: 10,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gridTile: {
    width: '31.4%',
    minHeight: 94,
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: 12,
    gap: 10,
    justifyContent: 'space-between',
  },
  tileIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
