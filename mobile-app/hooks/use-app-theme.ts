import { useColorScheme } from 'react-native';
import { useAppStore } from '@/store/app-store';
import { DarkTheme, LightTheme, ThemePalette } from '@/theme/tokens';

export function useAppTheme(): ThemePalette {
  const systemScheme = useColorScheme();
  const themeMode = useAppStore((s) => s.themeMode);
  const resolved = themeMode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : themeMode;
  return resolved === 'dark' ? DarkTheme : LightTheme;
}
