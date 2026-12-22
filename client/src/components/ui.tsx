import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, type ReactNode, useState } from 'react';
import {
  ActivityIndicator, Image, type StyleProp, StyleSheet, Text, TextInput, type TextInputProps, type TextProps, View, type ViewStyle,
} from 'react-native';

import { notifyError } from '../lib/dialogs';
import { pickPhoto } from '../lib/photo';
import { colors, fonts, radius, shadow, space, type } from '../lib/theme';
import { Appear, Press } from './motion';

export type IconName = ComponentProps<typeof Ionicons>['name'];

const HEADERS = ['display', 'title', 'heading'];

export function T({ kind = 'body', style, ...props }: TextProps & { kind?: keyof typeof type }) {
  return <Text accessibilityRole={HEADERS.includes(kind) ? 'header' : undefined} {...props} style={[type[kind], style]} />;
}

type ButtonProps = {
  title: string;
  onPress: () => unknown;
  kind?: 'primary' | 'quiet' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

const buttonInk = { primary: colors.onBrand, quiet: colors.brand, danger: colors.danger };

/** Пока обработчик не завершился, кнопка занята. Ошибку показывает сама. */
export function Button({ title, onPress, kind = 'primary', icon, disabled, style }: ButtonProps) {
  const [busy, setBusy] = useState(false);
  const color = disabled ? colors.soft : buttonInk[kind];
  const press = async () => {
    setBusy(true);
    try {
      await onPress();
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Press
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={press}
      style={[styles.button, styles[kind], disabled && styles.off, style]}>
      {busy ? <ActivityIndicator size="small" color={color} /> : icon && <Ionicons name={icon} size={20} color={color} />}
      <Text style={[styles.buttonText, { color }]}>{title}</Text>
    </Press>
  );
}

type IconButtonProps = {
  icon: IconName;
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'quiet' | 'live' | 'onBrand';
  disabled?: boolean;
};

export function IconButton({ icon, label, onPress, kind = 'quiet', disabled }: IconButtonProps) {
  return (
    <Press
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={4}
      scaleTo={0.9}
      onPress={onPress}
      style={[styles.icon, styles[kind], disabled && styles.off]}>
      <Ionicons name={icon} size={20} color={disabled ? colors.soft : kind === 'quiet' ? colors.brand : colors.onBrand} />
    </Press>
  );
}

export function Field({ label, style, onFocus, onBlur, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.hint}
        selectionColor={colors.brand}
        cursorColor={colors.brand}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, focused && styles.focused, style]}
      />
    </View>
  );
}

type PhotoFieldProps = {
  label: string;
  uri: string | null;
  current?: string | null;
  square?: boolean;
  onChange: (uri: string | null) => void;
};

export function PhotoField({ label, uri, current, square, onChange }: PhotoFieldProps) {
  const shown = uri ?? current;
  const pick = async () => {
    try {
      const next = await pickPhoto(square);
      if (next) onChange(next);
    } catch (e) {
      notifyError(e);
    }
  };
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.photoRow}>
        <Press accessibilityLabel={shown ? `${label}: выбрать другую` : `${label}: выбрать`} onPress={pick} style={styles.photo}>
          {shown
            ? <Image source={{ uri: shown }} style={StyleSheet.absoluteFill} accessibilityLabel="Выбранная фотография" />
            : <Ionicons name="image-outline" size={26} color={colors.soft} />}
        </Press>
        <View style={styles.photoActions}>
          <Button kind="quiet" title={shown ? 'Выбрать другую' : 'Выбрать фото'} onPress={pick} />
          {uri && <Button kind="quiet" title="Убрать" onPress={() => onChange(null)} />}
        </View>
      </View>
    </View>
  );
}

/** Белая группа. Строки внутри разделяет Row. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

type RowProps = {
  title: string;
  value?: string;
  icon?: IconName;
  /** Вместо значка слева, например портрет. */
  media?: ReactNode;
  /** Значок справа: шеврон, стрелка, галочка. */
  end?: IconName;
  first?: boolean;
  selected?: boolean;
  danger?: boolean;
  onPress?: () => void;
};

export function Row({ title, value, icon, media, end, first, selected, danger, onPress }: RowProps) {
  const color = danger ? colors.danger : colors.brand;
  const content = (
    <>
      {media ?? (icon && <Ionicons name={icon} size={20} color={color} />)}
      <View style={[styles.rowBody, !first && styles.rowLine]}>
        <View style={styles.grow}>
          <T style={danger && { color }}>{title}</T>
          {value && <T kind="caption">{value}</T>}
        </View>
        {end && <Ionicons name={end} size={18} color={selected ? colors.brand : colors.soft} />}
      </View>
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return <Press accessibilityState={{ selected }} scaleTo={0.985} onPress={onPress} style={styles.row}>{content}</Press>;
}

/** Пустой экран или ошибка: что случилось и что сделать. */
export function Empty({ icon, title, text, action }: { icon: IconName; title: string; text: string; action?: ReactNode }) {
  return (
    <Appear style={styles.empty}>
      <View style={styles.emptyIcon}><Ionicons name={icon} size={28} color={colors.brand} /></View>
      <T kind="heading" style={styles.centered}>{title}</T>
      <T kind="muted" style={styles.centered}>{text}</T>
      {action && <View style={styles.emptyAction}>{action}</View>}
    </Appear>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  button: {
    minHeight: 52, paddingHorizontal: space.l, paddingVertical: space.m, borderRadius: radius.full,
    flexDirection: 'row', gap: space.s, alignItems: 'center', justifyContent: 'center',
  },
  buttonText: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, flexShrink: 1, textAlign: 'center' },
  primary: { backgroundColor: colors.brand },
  quiet: { backgroundColor: colors.brandSoft },
  danger: { backgroundColor: colors.liveSoft },
  live: { backgroundColor: colors.live },
  onBrand: { backgroundColor: colors.brandRaised },
  off: { backgroundColor: colors.sunken },
  icon: { width: 44, height: 44, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  field: { gap: space.s },
  label: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.soft },
  input: {
    minHeight: 52, paddingHorizontal: 16, paddingVertical: 14, borderRadius: radius.s, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, color: colors.ink, fontFamily: fonts.regular, fontSize: 16,
  },
  focused: { borderColor: colors.brand },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  photo: {
    width: 88, height: 88, borderRadius: radius.m, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sunken,
  },
  photoActions: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  card: { backgroundColor: colors.surface, borderRadius: radius.m, borderCurve: 'continuous', ...shadow.card },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 16 },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 56, paddingVertical: space.m, paddingRight: 16 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  empty: { alignItems: 'center', gap: space.s, paddingVertical: space.xl, paddingHorizontal: space.l },
  emptyIcon: {
    width: 64, height: 64, borderRadius: radius.full, marginBottom: space.s,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandSoft,
  },
  emptyAction: { marginTop: space.m },
  centered: { textAlign: 'center' },
});
