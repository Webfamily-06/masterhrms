import React from 'react';
import { Tabs } from 'expo-router';
import { LiquidGlassTabBar } from '@/components/navigation/liquid-glass-tab-bar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppStore } from '@/store/app-store';
import { isHrUser } from '@/utils/roles';

export default function TabLayout() {
  const theme = useAppTheme();
  const user = useAppStore((s) => s.user);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const isHrMode = activeWorkspaceMode === 'hr' && isHrUser(user);

  return (
    <Tabs
      tabBar={(props) => <LiquidGlassTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: {
          backgroundColor: theme.bgCanvas,
          paddingBottom: 88,
        },
      }}
    >
      <Tabs.Screen name="home" options={{ title: isHrMode ? 'Dashboard' : 'Home' }} />
      <Tabs.Screen name="attendance" options={{ title: isHrMode ? 'People' : 'Attendance' }} />
      <Tabs.Screen name="requests" options={{ title: isHrMode ? 'Approvals' : 'Requests' }} />
      <Tabs.Screen name="apps" options={{ title: isHrMode ? 'Modules' : 'Explore' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      <Tabs.Screen name="search" options={{ title: 'Search' }} />
    </Tabs>
  );
}
