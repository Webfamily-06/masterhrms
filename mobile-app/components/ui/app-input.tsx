import React, { forwardRef, useCallback, useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import {
  COUNTRY_DIAL_CODES,
  formatInrInputValue,
  getCounterTone,
  maskSensitiveText,
  normalizePhoneWithDialCode,
} from '@/components/ui/app-input-helpers';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, FontFamily, LightTheme, Radius } from '@/theme/tokens';
import { impactLight, selectionTick } from '@/utils/haptics';

export {
  COUNTRY_DIAL_CODES,
  formatInrInputValue,
  getCounterTone,
  maskSensitiveText,
  normalizePhoneWithDialCode,
};

export type AppInputVariant =
  | 'default'
  | 'password'
  | 'phone'
  | 'currency'
  | 'search'
  | 'multiline'
  | 'masked';

export interface AppInputProps extends TextInputProps {
  label?: string;
  error?: string | null;
  helperText?: string | null;
  required?: boolean;
  containerStyle?: ViewStyle;
  /** Standardized input grammar covering all 14 MasterHRMS mobile reference archetypes. */
  variant?: AppInputVariant;
  leadingIcon?: AppSymbolName;
  trailingIcon?: AppSymbolName;
  onTrailingPress?: () => void;
  trailingAccessibilityLabel?: string;
  /** Fixed prefix inside the input frame (defaults to ₹ for currency variant). */
  prefixText?: string;
  /** Fixed suffix inside the input frame (e.g., "hrs", "days", "%"). */
  suffixText?: string;
  /** Shows an accessible 44x44 clear button whenever text is non-empty. */
  clearable?: boolean;
  onClear?: () => void;
  /** Renders live count/maxLength indicator when maxLength is specified. */
  showCounter?: boolean;
  /** ISO country label (e.g. "IN") for phone variant. */
  countryCode?: string;
  /** Country dial code (e.g. "+91") for phone variant. */
  dialCode?: string;
  onPressDialCode?: () => void;
  /** Sensitive field masking state for Bank Account / PAN / Aadhaar / UAN. */
  unmasked?: boolean;
  visibleMaskedDigits?: number;
  onRequestUnmask?: () => void | Promise<void>;
  /** Turns the field into an identically-styled pressable picker trigger (Date/Time/Select). */
  onPressField?: () => void;
  /** Optional inline badge shown in the label row (e.g., computed "2.5 hrs" or "3 days"). */
  labelBadge?: string | null;
}

/**
 * MasterHRMS Standardized Theme-Aware Input Primitive (AppInput v2).
 * Complies with all 10 MasterHRMS UX/Accessibility Laws:
 * - >= 48pt minimum touch height (>= 44pt iOS / 48dp Android)
 * - >= 16pt readable input typography (prevents mobile auto-zoom & guarantees legibility)
 * - 4px label-to-field proximity spacing & >= 4.5:1 Light/Dark contrast
 * - GPU-safe focus ring transition honoring system Reduce Motion
 * - Zero domain-store coupling
 */
export const AppInput = forwardRef<React.ComponentRef<typeof TextInput>, AppInputProps>(
  function AppInput(
    {
      label,
      error,
      helperText,
      required,
      containerStyle,
      style,
      accessibilityLabel,
      variant = 'default',
      leadingIcon,
      trailingIcon,
      onTrailingPress,
      trailingAccessibilityLabel,
      prefixText,
      suffixText,
      clearable,
      onClear,
      showCounter,
      maxLength,
      countryCode = 'IN',
      dialCode = '+91',
      onPressDialCode,
      unmasked = false,
      visibleMaskedDigits = 4,
      onRequestUnmask,
      onPressField,
      labelBadge,
      value,
      onChangeText,
      onFocus,
      onBlur,
      multiline,
      secureTextEntry,
      keyboardType,
      editable,
      placeholder,
      ...props
    },
    ref
  ) {
    const theme = useAppTheme();
    const resolved = theme.mode === 'dark' ? DarkTheme : LightTheme;
    const reducedMotion = useReducedMotion();

    const [focused, setFocused] = useState(false);
    const [passwordVisible, setPasswordVisible] = useState(false);
    const [localUnmasked, setLocalUnmasked] = useState(unmasked);

    useEffect(() => {
      setLocalUnmasked(unmasked);
    }, [unmasked]);

    const focusProgress = useSharedValue(0);

    useEffect(() => {
      const target = error ? 2 : focused ? 1 : 0;
      if (reducedMotion) {
        focusProgress.set(target);
      } else {
        focusProgress.set(withTiming(target, { duration: 160 }));
      }
    }, [error, focused, focusProgress, reducedMotion]);

    const animatedFrameStyle = useAnimatedStyle(() => {
      const borderColor = interpolateColor(
        focusProgress.get(),
        [0, 1, 2],
        [resolved.border, resolved.brandPrimary, resolved.danger]
      );
      return {
        borderColor,
      };
    });

    const isMultiline = Boolean(multiline || variant === 'multiline');
    const isPassword = variant === 'password';
    const isPhone = variant === 'phone';
    const isCurrency = variant === 'currency';
    const isSearch = variant === 'search';
    const isMasked = variant === 'masked';
    const isDisabled = editable === false;
    const isPickerTrigger = typeof onPressField === 'function';

    const stringVal = typeof value === 'string' ? value : '';
    const resolvedLeadingIcon = leadingIcon ?? (isSearch ? 'magnifyingglass' : undefined);
    const resolvedPrefix = prefixText ?? (isCurrency ? '₹' : undefined);
    const resolvedKeyboardType =
      keyboardType ??
      (isPhone ? 'phone-pad' : isCurrency ? 'decimal-pad' : 'default');
    const showClearButton = Boolean(
      (clearable || isSearch) && stringVal.length > 0 && !isDisabled && !isPickerTrigger
    );

    const handleChangeText = useCallback(
      (next: string) => {
        if (!onChangeText) return;
        if (isCurrency) {
          onChangeText(formatInrInputValue(next, true));
          return;
        }
        onChangeText(next);
      },
      [isCurrency, onChangeText]
    );

    const handleClear = useCallback(() => {
      selectionTick();
      if (onClear) {
        onClear();
      } else {
        onChangeText?.('');
      }
    }, [onChangeText, onClear]);

    const handleTogglePassword = useCallback(() => {
      selectionTick();
      setPasswordVisible((prev) => !prev);
    }, []);

    const handleToggleMask = useCallback(() => {
      impactLight();
      if (onRequestUnmask) {
        void onRequestUnmask();
      } else {
        setLocalUnmasked((prev) => !prev);
      }
    }, [onRequestUnmask]);

    const counterTone =
      maxLength && showCounter ? getCounterTone(stringVal.length, maxLength) : null;
    const counterColor =
      counterTone === 'danger'
        ? resolved.danger
        : counterTone === 'warning'
          ? resolved.warning
          : resolved.textMuted;

    const displayedMaskedValue =
      isMasked && !localUnmasked ? maskSensitiveText(stringVal, visibleMaskedDigits) : stringVal;

    const fieldFrameBg = isDisabled ? resolved.bgSurfaceAlt : resolved.bgSurface;
    const frameRadius = isSearch ? Radius.full : Radius.md;

    const frameContent = (
      <Animated.View
        style={[
          styles.frame,
          {
            backgroundColor: fieldFrameBg,
            borderRadius: frameRadius,
            minHeight: isMultiline ? 104 : 48,
            alignItems: isMultiline ? 'flex-start' : 'center',
            opacity: isDisabled ? 0.65 : 1,
          },
          animatedFrameStyle,
        ]}
      >
        {isPhone ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Country code ${countryCode} ${dialCode}`}
            disabled={!onPressDialCode || isDisabled}
            onPress={() => {
              selectionTick();
              onPressDialCode?.();
            }}
            style={({ pressed }) => [
              styles.dialTrigger,
              {
                borderRightColor: resolved.borderSubtle,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <Text style={[styles.dialIso, { color: resolved.textSecondary }]}>{countryCode}</Text>
            <Text style={[styles.dialCode, { color: resolved.textPrimary }]}>{dialCode}</Text>
            {onPressDialCode ? (
              <AppSymbol name="chevron.down" size={12} color={resolved.textMuted} weight="semibold" />
            ) : null}
          </Pressable>
        ) : null}

        {resolvedLeadingIcon ? (
          <View style={[styles.leadingSlot, isMultiline ? styles.multilineIconOffset : null]}>
            <AppSymbol
              name={resolvedLeadingIcon}
              size={18}
              color={focused ? resolved.brandPrimary : resolved.icon}
              weight="medium"
            />
          </View>
        ) : null}

        {resolvedPrefix ? (
          <Text
            style={[
              styles.affixText,
              {
                color: resolved.textSecondary,
                paddingLeft: resolvedLeadingIcon ? 0 : 14,
              },
            ]}
          >
            {resolvedPrefix}
          </Text>
        ) : null}

        {isPickerTrigger ? (
          <View style={styles.pickerValueWrap}>
            <Text
              numberOfLines={1}
              style={[
                styles.pickerValueText,
                {
                  color: stringVal ? resolved.textPrimary : resolved.textMuted,
                },
              ]}
            >
              {stringVal || placeholder || 'Select…'}
            </Text>
          </View>
        ) : isMasked && !localUnmasked ? (
          <View style={styles.pickerValueWrap}>
            <Text
              numberOfLines={1}
              accessibilityLabel={`${label || 'Sensitive field'} masked`}
              style={[
                styles.pickerValueText,
                styles.tabularText,
                {
                  color: stringVal ? resolved.textPrimary : resolved.textMuted,
                },
              ]}
            >
              {displayedMaskedValue || placeholder || '••••••••'}
            </Text>
          </View>
        ) : (
          <TextInput
            ref={ref}
            accessibilityLabel={accessibilityLabel || label || placeholder}
            accessibilityState={{ disabled: isDisabled }}
            editable={editable}
            multiline={isMultiline}
            textAlignVertical={isMultiline ? 'top' : 'center'}
            maxLength={maxLength}
            value={value}
            onChangeText={handleChangeText}
            placeholder={placeholder}
            placeholderTextColor={resolved.textMuted}
            keyboardType={resolvedKeyboardType}
            secureTextEntry={isPassword ? !passwordVisible : secureTextEntry}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            style={[
              styles.input,
              isCurrency || isPhone ? styles.tabularText : null,
              isMultiline ? styles.multilineInput : null,
              Platform.OS === 'web'
                ? ({ outlineStyle: 'none', outlineWidth: 0 } as unknown as ViewStyle)
                : null,
              {
                color: resolved.textPrimary,
                paddingLeft: isPhone || resolvedLeadingIcon || resolvedPrefix ? 8 : 14,
              },
              style,
            ]}
            {...props}
          />
        )}

        {suffixText ? (
          <Text style={[styles.suffixText, { color: resolved.textSecondary }]}>{suffixText}</Text>
        ) : null}

        {showClearButton ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label || 'input'}`}
            onPress={handleClear}
            style={({ pressed }) => [styles.iconBtn, pressed ? styles.iconBtnPressed : null]}
          >
            <AppSymbol name="xmark.circle.fill" size={18} color={resolved.textMuted} />
          </Pressable>
        ) : null}

        {isPassword ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
            onPress={handleTogglePassword}
            style={({ pressed }) => [styles.iconBtn, pressed ? styles.iconBtnPressed : null]}
          >
            <AppSymbol
              name={passwordVisible ? 'eye.slash' : 'eye'}
              size={18}
              color={resolved.icon}
              weight="medium"
            />
          </Pressable>
        ) : null}

        {isMasked ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={localUnmasked ? 'Mask sensitive value' : 'Reveal sensitive value'}
            onPress={handleToggleMask}
            style={({ pressed }) => [styles.iconBtn, pressed ? styles.iconBtnPressed : null]}
          >
            <AppSymbol
              name={localUnmasked ? 'eye.slash' : 'eye'}
              size={18}
              color={localUnmasked ? resolved.brandPrimary : resolved.icon}
              weight="medium"
            />
          </Pressable>
        ) : null}

        {trailingIcon ? (
          onTrailingPress ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={trailingAccessibilityLabel || 'Field action'}
              disabled={isDisabled}
              onPress={() => {
                impactLight();
                onTrailingPress();
              }}
              style={({ pressed }) => [styles.iconBtn, pressed ? styles.iconBtnPressed : null]}
            >
              <AppSymbol name={trailingIcon} size={18} color={resolved.icon} weight="medium" />
            </Pressable>
          ) : (
            <View style={styles.trailingStaticSlot}>
              <AppSymbol name={trailingIcon} size={18} color={resolved.icon} weight="medium" />
            </View>
          )
        ) : isPickerTrigger ? (
          <View style={styles.trailingStaticSlot}>
            <AppSymbol name="chevron.down" size={16} color={resolved.textMuted} weight="semibold" />
          </View>
        ) : null}
      </Animated.View>
    );

    return (
      <View style={[styles.container, containerStyle]}>
        {label || labelBadge ? (
          <View style={styles.labelRow}>
            {label ? (
              <Text style={[styles.label, { color: resolved.textPrimary }]}>
                {label}
                {required ? <Text style={{ color: resolved.danger }}> *</Text> : null}
              </Text>
            ) : (
              <View />
            )}
            {labelBadge ? (
              <View style={[styles.labelBadge, { backgroundColor: resolved.bgBrandSoft }]}>
                <Text style={[styles.labelBadgeText, { color: resolved.brandPrimary }]}>
                  {labelBadge}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {isPickerTrigger ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel || label || placeholder}
            accessibilityState={{ disabled: isDisabled }}
            disabled={isDisabled}
            onPress={() => {
              impactLight();
              onPressField?.();
            }}
            style={({ pressed }) => [pressed ? { opacity: 0.88 } : null]}
          >
            {frameContent}
          </Pressable>
        ) : (
          frameContent
        )}

        {error || helperText || (showCounter && maxLength) ? (
          <View style={styles.footerRow}>
            <View style={styles.footerMessageWrap}>
              {error ? (
                <Text accessibilityRole="alert" style={[styles.errorText, { color: resolved.danger }]}>
                  {error}
                </Text>
              ) : helperText ? (
                <Text style={[styles.helperText, { color: resolved.textSecondary }]}>
                  {helperText}
                </Text>
              ) : null}
            </View>
            {showCounter && maxLength ? (
              <Text style={[styles.counterText, styles.tabularText, { color: counterColor }]}>
                {`${stringVal.length}/${maxLength}`}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    gap: 4,
    width: '100%',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  label: {
    fontFamily: FontFamily.semiBold,
    fontSize: 13,
    lineHeight: 18,
  },
  labelBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  labelBadgeText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 13,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  frame: {
    flexDirection: 'row',
    width: '100%',
    borderWidth: 1.5,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  dialTrigger: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingLeft: 12,
    paddingRight: 10,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  dialIso: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
    letterSpacing: 0.3,
  },
  dialCode: {
    fontFamily: FontFamily.semiBold,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  leadingSlot: {
    paddingLeft: 14,
    paddingRight: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  multilineIconOffset: {
    paddingTop: 14,
  },
  affixText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 16,
    paddingRight: 2,
  },
  input: {
    flex: 1,
    minHeight: 48,
    paddingRight: 12,
    paddingVertical: 11,
    fontFamily: FontFamily.regular,
    fontSize: 16,
    lineHeight: 22,
  },
  multilineInput: {
    minHeight: 100,
    paddingTop: 12,
    paddingBottom: 12,
  },
  pickerValueWrap: {
    flex: 1,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  pickerValueText: {
    fontFamily: FontFamily.regular,
    fontSize: 16,
    lineHeight: 22,
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },
  suffixText: {
    fontFamily: FontFamily.medium,
    fontSize: 13,
    paddingRight: 12,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconBtnPressed: {
    opacity: 0.65,
  },
  trailingStaticSlot: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 2,
  },
  footerMessageWrap: {
    flex: 1,
  },
  errorText: {
    fontFamily: FontFamily.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  helperText: {
    fontFamily: FontFamily.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  counterText: {
    fontFamily: FontFamily.medium,
    fontSize: 13,
    lineHeight: 18,
    flexShrink: 0,
  },
});
