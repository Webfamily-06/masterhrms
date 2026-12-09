import { Platform, useColorScheme } from 'react-native';
import { useAppStore } from '@/store/app-store';
import {
  DarkTheme,
  IosSystemDarkTheme,
  IosSystemLightTheme,
  LightTheme,
  ThemePalette,
} from '@/theme/tokens';

export function useAppTheme(): ThemePalette {
  const systemScheme = useColorScheme();
  const themeMode = useAppStore((s) => s.themeMode);
  const resolved = themeMode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : themeMode;

  if (Platform.OS === 'ios' && themeMode === 'system') {
    return resolved === 'dark' ? IosSystemDarkTheme : IosSystemLightTheme;
  }

  return resolved === 'dark' ? DarkTheme : LightTheme;
}
