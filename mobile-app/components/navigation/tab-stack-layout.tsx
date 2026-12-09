import React from 'react';
import { Platform } from 'react-native';
import { Stack } from 'expo-router';
import { TabSwipeNavigator } from '@/components/navigation/tab-swipe-navigator';
import { useAppTheme } from '@/hooks/use-app-theme';
import { FontFamily } from '@/theme/tokens';

export function TabStackLayout() {
  const theme = useAppTheme();

  return (
    <TabSwipeNavigator>
      <Stack
        screenOptions={{
          headerLargeTitleEnabled: true,
          headerTransparent: Platform.OS === 'ios',
          headerShadowVisible: false,
          headerTintColor: theme.brandPrimary,
          headerBackButtonDisplayMode: 'minimal',
          headerTitleStyle: {
            fontFamily: FontFamily.bold,
          },
          headerLargeTitleStyle: {
            fontFamily: FontFamily.extraBold,
          },
          contentStyle: {
            backgroundColor: theme.bgCanvas,
          },
        }}
      />
    </TabSwipeNavigator>
  );
}
