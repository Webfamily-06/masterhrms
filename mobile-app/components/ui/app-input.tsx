import React, { forwardRef } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';

export interface AppInputProps extends TextInputProps {
  label?: string;
  error?: string | null;
  helperText?: string | null;
  required?: boolean;
  containerStyle?: ViewStyle;
}

/**
 * Pure reusable native TextInput primitive (CHK-01.08, CHK-03.04, CHK-03.06).
 * Enforces >= 46pt touch height, 16pt readable text, accessible labels, and zero domain-store coupling.
 */
export const AppInput = forwardRef<React.ComponentRef<typeof TextInput>, AppInputProps>(function AppInput(
  { label, error, helperText, required, containerStyle, style, accessibilityLabel, ...props },
  ref
) {
  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={styles.required}> *</Text> : null}
        </Text>
      ) : null}
      <TextInput
        ref={ref}
        accessibilityLabel={accessibilityLabel || label}
        accessibilityState={{ disabled: props.editable === false }}
        placeholderTextColor="#64748b"
        style={[
          styles.input,
          error ? styles.inputError : null,
          props.editable === false ? styles.inputDisabled : null,
          style,
        ]}
        {...props}
      />
      {error ? (
        <Text accessibilityRole="alert" style={styles.errorText}>
          {error}
        </Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: 6,
    width: '100%',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
  },
  required: {
    color: '#b91c1c',
  },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: '#0f172a',
    backgroundColor: '#ffffff',
  },
  inputError: {
    borderColor: '#b91c1c',
  },
  inputDisabled: {
    opacity: 0.6,
    backgroundColor: '#f1f5f9',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#b91c1c',
  },
  helperText: {
    fontSize: 12,
    color: '#475569',
  },
});
