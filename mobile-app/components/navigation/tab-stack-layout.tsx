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
          headerStyle:
            Platform.OS === 'web'
              ? {
                  backgroundColor:
                    theme.mode === 'dark' ? 'rgba(18, 20, 28, 0.78)' : 'rgba(255, 255, 255, 0.76)',
                }
              : undefined,
          headerTintColor: theme.textPrimary,
          headerBackButtonDisplayMode: 'minimal',
          headerTitleStyle: {
            fontFamily: FontFamily.bold,
            color: theme.textPrimary,
          },
          headerLargeTitleStyle: {
            fontFamily: FontFamily.extraBold,
            color: theme.textPrimary,
          },
          contentStyle: {
            backgroundColor: theme.bgCanvas,
          },
        }}
      />
    </TabSwipeNavigator>
  );
}
