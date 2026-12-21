import React, { useRef, useState } from 'react';
import {
  Platform,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getApiBaseUrl, isAllowedRuntimeApiOrigin, resolveEnvironment, setRuntimeApiOrigin } from '@/services/env';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { normalizeTenantSlug } from '@/utils/host-normalization';

export default function WorkspaceConfigSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const tenant = useAppStore((s) => s.tenant);
  const setTenant = useAppStore((s) => s.setTenant);

  const [workspaceSlug, setWorkspaceSlug] = useState(tenant.slug || '');
  const [apiServerUrl, setApiServerUrl] = useState(getApiBaseUrl());
  const [saving, setSaving] = useState(false);
  const apiUrlRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSaveAll = async () => {
    setErrorMsg(null);
    const cleanedUrl = apiServerUrl.trim();
    if (!cleanedUrl || !isAllowedRuntimeApiOrigin(cleanedUrl)) {
      setErrorMsg(
        resolveEnvironment() === 'production'
          ? 'Production builds only allow verified https://*.masterhrms.com server URLs.'
          : 'Enter a valid http:// or https:// server URL.'
      );
      notifyError();
      return;
    }

    setSaving(true);
    try {
      setRuntimeApiOrigin(cleanedUrl);
      const cleanedSlug = normalizeTenantSlug(workspaceSlug);
      if (!cleanedSlug) {
        await setTenant({
          slug: '',
          name: 'Master HRMS',
          primaryColor: '#FF6B00',
          resolved: false,
        });
      } else {
        const info = await hrmsApi.resolveTenant(cleanedSlug);
        await setTenant(info);
      }
      notifySuccess();
      router.back();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save workspace configuration.');
      notifyError();
    } finally {
      setSaving(false);
    }
  };

  return (
    <View
      style={[
        styles.root,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      <Stack.Screen options={{ title: 'Organization Workspace' }} />
      <HeaderToolbar
        placement="left"
        items={[
          {
            key: 'cancel',
            icon: 'xmark',
            accessibilityLabel: 'Cancel',
            disabled: saving,
            onPress: () => router.back(),
          },
        ]}
      />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'save',
            icon: 'checkmark',
            accessibilityLabel: 'Save Workspace',
            disabled: saving,
            onPress: () => void handleSaveAll(),
          },
        ]}
      />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        extraScrollHeight={104}
      >
          <GroupedSection
            title="Tenant Routing"
            footer="Employee accounts are provisioned by your company HR administrator."
          >
            <GroupedRow>
              <View style={styles.labelRow}>
                <AppSymbol name="building" size={15} color={theme.accentInfo} weight="semibold" />
                <AppText variant="captionSemiBold">Company Workspace Slug (Optional)</AppText>
              </View>
              <TextInput
                value={workspaceSlug}
                onChangeText={setWorkspaceSlug}
                placeholder="company-slug"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="organization"
                textContentType="organizationName"
                returnKeyType="next"
                onSubmitEditing={() => apiUrlRef.current?.focus()}
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.bgCanvas,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  },
                ]}
              />
            </GroupedRow>
            <GroupedRow>
              <View style={styles.labelRow}>
                <AppSymbol name="server" size={15} color={theme.textSecondary} weight="semibold" />
                <AppText variant="captionSemiBold">API Server Endpoint</AppText>
              </View>
              <TextInput
                ref={apiUrlRef}
                value={apiServerUrl}
                onChangeText={setApiServerUrl}
                placeholder="https://www.masterhrms.com"
                placeholderTextColor={theme.textMuted}
                keyboardType="url"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="url"
                textContentType="URL"
                returnKeyType="done"
                onSubmitEditing={() => void handleSaveAll()}
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.bgCanvas,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  },
                ]}
              />
            </GroupedRow>
          </GroupedSection>

          {errorMsg ? (
            <AppText variant="captionSemiBold" color={theme.danger} style={styles.errorText}>
              {errorMsg}
            </AppText>
          ) : null}

          {Platform.OS === 'web' ? (
            <AppButton
              label={saving ? 'Saving...' : 'Save Workspace'}
              variant="primary"
              loading={saving}
              onPress={() => void handleSaveAll()}
            />
          ) : null}
        </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 32,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  errorText: {
    paddingHorizontal: 6,
  },
});
