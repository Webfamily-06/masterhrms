import React from 'react';
import { ColorValue, Text, TextProps } from 'react-native';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Typography } from '@/theme/tokens';

export type TextVariant = keyof typeof Typography;

interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: ColorValue;
  tabular?: boolean;
}

export function AppText({
  variant = 'body',
  color,
  tabular,
  style,
  children,
  ...rest
}: AppTextProps) {
  const theme = useAppTheme();
  return (
    <Text
      style={[
        Typography[variant],
        { color: color ?? theme.textPrimary },
        tabular ? { fontVariant: ['tabular-nums'] } : undefined,
        style,
      ]}
      {...rest}
    >
      {children}
    </Text>
  );
}
