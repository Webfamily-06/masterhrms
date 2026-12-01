import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Link, Stack } from 'expo-router';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';

export default function NotFoundScreen() {
  const theme = useAppTheme();
  return (
    <>
      <Stack.Screen options={{ title: 'Route Not Found' }} />
      <View style={[styles.container, { backgroundColor: theme.bgCanvas }]}>
        <AppText variant="h2">This screen does not exist.</AppText>
        <Link href="/" style={styles.link}>
          <AppText variant="bodySemiBold" color={theme.accentInfo}>
            Return to Master HRMS
          </AppText>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 12,
  },
  link: {
    paddingVertical: 12,
  },
});
