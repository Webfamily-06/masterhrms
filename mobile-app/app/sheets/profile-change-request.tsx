import React from 'react';
import { StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ProfileChangeRequestForm,
} from '@/components/ess/ProfileChangeRequestForm';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';

export default function ProfileChangeRequestSheet() {
  const router = useRouter();

  return (
    <BottomSheetFrame
      title="Profile Change Request"
      variant="sheet"
      onClose={() => router.back()}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ProfileChangeRequestForm onCompleted={() => router.back()} />
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 32 },
});
