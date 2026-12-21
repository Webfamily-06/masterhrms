import React from 'react';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiquidGlassTabBar } from '@/components/navigation/liquid-glass-tab-bar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppStore } from '@/store/app-store';
import { isHrUser } from '@/utils/roles';

export default function TabLayout() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const user = useAppStore((s) => s.user);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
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
      <Tabs.Screen name="home" options={{ title: 'Home' }} />
      <Tabs.Screen name="apps" options={{ title: 'Explore' }} />
      <Tabs.Screen name="requests" options={{ title: isHrMode ? 'Approvals' : 'Inbox' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      <Tabs.Screen name="saved" options={{ title: 'Saved' }} />
      <Tabs.Screen name="attendance" options={{ href: null, title: isHrMode ? 'People' : 'Shift' }} />
      <Tabs.Screen name="search" options={{ href: null, title: 'Search' }} />
    </Tabs>
  );
}
