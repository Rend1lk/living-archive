import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, type ReactNode, useState } from 'react';
import {
  ActivityIndicator, Image, Pressable, type StyleProp, StyleSheet, Text, TextInput, type TextInputProps, type TextProps,
  View, type ViewStyle,
} from 'react-native';

import { useArchive } from '../lib/archive';
import { notifyError } from '../lib/dialogs';
import { pickPhoto } from '../lib/photo';
import { useSound } from '../lib/sound';
import { colors, fonts } from '../lib/theme';

type Kind = 'body' | 'title' | 'heading' | 'muted' | 'story' | 'warning';

export function T({ kind = 'body', style, ...props }: TextProps & { kind?: Kind }) {
  const role = kind === 'title' || kind === 'heading' ? 'header' : undefined;
  return <Text accessibilityRole={role} {...props} style={[styles[kind], style]} />;
}

type ButtonProps = {
  title: string;
  onPress: () => unknown;
  kind?: 'primary' | 'quiet' | 'danger' | 'live';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Пока обработчик не завершился, кнопка занята. Ошибку показывает сама. */
export function Button({ title, onPress, kind = 'primary', disabled, style }: ButtonProps) {
  const [busy, setBusy] = useState(false);
  const color = disabled ? colors.soft : kind === 'danger' ? colors.danger : kind === 'quiet' ? colors.ink : colors.ground;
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
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={press}
      style={({ pressed }) => [styles.button, styles[`${kind}Button`], disabled && styles.off, (pressed || busy) && styles.dim, style]}>
      {busy && <ActivityIndicator size="small" color={color} />}
      <Text style={[styles.buttonText, { color }]}>{title}</Text>
    </Pressable>
  );
}

type IconButtonProps = {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'quiet' | 'live';
  disabled?: boolean;
};

export function IconButton({ icon, label, onPress, kind = 'quiet', disabled }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [styles.icon, styles[`${kind}Button`], disabled && styles.off, pressed && styles.dim]}>
      <Ionicons name={icon} size={20} color={disabled ? colors.soft : kind === 'quiet' ? colors.ink : colors.ground} />
    </Pressable>
  );
}

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={colors.soft} keyboardAppearance="dark" {...props} style={[styles.input, style]} />
    </View>
  );
}

export function PhotoField({ label, uri, current, onChange }: { label: string; uri: string | null; current?: string | null; onChange: (uri: string | null) => void }) {
  const shown = uri ?? current;
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {shown && <Image source={{ uri: shown }} style={styles.preview} accessibilityLabel="Выбранная фотография" />}
      <View style={styles.row}>
        <Button kind="quiet" title={shown ? 'Выбрать другую' : 'Выбрать фото'} onPress={async () => {
          const next = await pickPhoto();
          if (next) onChange(next);
        }} />
        {uri && <Button kind="quiet" title="Убрать" onPress={() => onChange(null)} />}
      </View>
    </View>
  );
}

export function StoryMedia({ title, photo, audio }: { title: string; photo?: string | null; audio?: string | null }) {
  const { api } = useArchive();
  const { playing, playFile, stop } = useSound();
  return (
    <>
      {photo && <Image source={{ uri: api.media(photo) }} style={styles.photo} accessibilityLabel={`Фотография к рассказу «${title}»`} />}
      {audio && (
        <Button
          kind="quiet"
          style={styles.start}
          title={playing === audio ? 'Остановить запись' : 'Слушать оригинал'}
          onPress={() => (playing === audio ? stop() : playFile(audio))}
        />
      )}
    </>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

const styles = StyleSheet.create({
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, color: colors.ink },
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, color: colors.ink },
  heading: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 26, color: colors.ink },
  muted: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.soft },
  story: { fontFamily: fonts.story, fontSize: 18, lineHeight: 29, color: colors.ink },
  warning: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.accent },
  button: {
    minHeight: 48, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 24,
    flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center',
  },
  buttonText: { fontFamily: fonts.bold, fontSize: 16, flexShrink: 1, textAlign: 'center' },
  primaryButton: { backgroundColor: colors.ink },
  quietButton: { backgroundColor: colors.card },
  dangerButton: { backgroundColor: colors.card },
  liveButton: { backgroundColor: colors.accent },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  off: { backgroundColor: colors.card },
  dim: { opacity: 0.45 },
  field: { gap: 8 },
  label: { fontFamily: fonts.regular, fontSize: 14, color: colors.soft },
  input: {
    minHeight: 50, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12,
    backgroundColor: colors.card, color: colors.ink, fontFamily: fonts.regular, fontSize: 16,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  start: { alignSelf: 'flex-start' },
  preview: { width: 120, height: 120, borderRadius: 12 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 12, backgroundColor: colors.card },
  card: { borderLeftWidth: 2, borderLeftColor: colors.line, paddingLeft: 14, gap: 12 },
});
