import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CompassOtterErrorView } from '@/components/ui/compass-otter-error-view';

export default function NotFoundScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false, title: 'Route Not Found' }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        <CompassOtterErrorView
          code="404"
          badge="404 NOT FOUND"
          headline="Uh-oh! This chart is lost"
          subcopy="We'll steer you back to familiar waters — the screen you opened doesn't exist or was moved."
          primaryLabel="Take me home"
          onPrimaryPress={() => router.replace('/')}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F0C968',
  },
  scroll: {
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
  },
});
