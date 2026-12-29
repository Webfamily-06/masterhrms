import React from 'react';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiquidGlassTabBar } from '@/components/navigation/liquid-glass-tab-bar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppStore } from '@/store/app-store';
import { isHrUser } from '@/utils/roles';
import { translateMobile } from '@/utils/i18n';

export default function TabLayout() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const user = useAppStore((s) => s.user);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const locale = (user as any)?.locale || 'en';
  const isHrMode = activeWorkspaceMode === 'hr' && isHrUser(user);

  // Dynamically clear the 34pt iOS home swipe bar + 62pt floating PEEK Liquid Glass capsule
  const tabDockClearance = Math.max(insets.bottom, 12) + 88;

  return (
    <Tabs
      tabBar={(props) => <LiquidGlassTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: {
          backgroundColor: theme.bgCanvas,
          paddingBottom: tabDockClearance,
        },
      }}
    >
      <Tabs.Screen name="home" options={{ title: translateMobile(locale, 'tabs.home', 'Home') }} />
      <Tabs.Screen
        name="attendance"
        options={{
          title: isHrMode
            ? translateMobile(locale, 'tabs.timePeople', 'Time & People')
            : translateMobile(locale, 'tabs.time', 'Time'),
        }}
      />
      <Tabs.Screen name="pay" options={{ title: translateMobile(locale, 'tabs.pay', 'Pay') }} />
      <Tabs.Screen name="copilot" options={{ title: translateMobile(locale, 'tabs.copilot', 'Copilot') }} />
      <Tabs.Screen name="profile" options={{ title: translateMobile(locale, 'tabs.more', 'More') }} />
      <Tabs.Screen name="requests" options={{ href: null, title: isHrMode ? translateMobile(locale, 'tabs.approvals', 'Approvals') : translateMobile(locale, 'tabs.inbox', 'Inbox') }} />
      <Tabs.Screen name="apps" options={{ href: null, title: 'Explore' }} />
      <Tabs.Screen name="search" options={{ href: null, title: 'Search' }} />
      <Tabs.Screen name="saved" options={{ href: null, title: 'Saved' }} />
    </Tabs>
  );
}
