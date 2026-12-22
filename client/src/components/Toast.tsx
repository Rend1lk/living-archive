import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { onToast } from '../lib/dialogs';
import { haptics } from '../lib/haptics';
import { colors, radius, shadow, space } from '../lib/theme';
import { nativeDriver } from './motion';
import { T } from './ui';

/** Один на приложение, стоит в корневом layout. Показывает сообщения toast(). */
export function ToastHost() {
  const { top } = useSafeAreaInsets();
  const [item, setItem] = useState<{ message: string } | null>(null);
  const [shown] = useState(() => new Animated.Value(0));

  useEffect(() => onToast((message) => {
    setItem({ message });
    haptics.success();
    AccessibilityInfo.announceForAccessibility(message);
  }), []);

  useEffect(() => {
    if (!item) return;
    const run = Animated.sequence([
      Animated.spring(shown, { toValue: 1, speed: 16, bounciness: 5, useNativeDriver: nativeDriver }),
      Animated.delay(2400),
      Animated.timing(shown, { toValue: 0, duration: 220, useNativeDriver: nativeDriver }),
    ]);
    run.start(({ finished }) => finished && setItem(null));
    return () => run.stop();
  }, [item, shown]);

  if (!item) return null;
  return (
    <Animated.View style={[styles.toast, {
      top: top + space.s,
      opacity: shown,
      transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }],
    }]}>
      <Ionicons name="checkmark-circle" size={22} color={colors.brand} />
      <T kind="label" style={styles.text}>{item.message}</T>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute', alignSelf: 'center', maxWidth: '90%', flexDirection: 'row', alignItems: 'center', gap: space.s, pointerEvents: 'none',
    paddingLeft: 14, paddingRight: space.l, paddingVertical: space.m, borderRadius: radius.l, backgroundColor: colors.surface, ...shadow.float,
  },
  text: { flexShrink: 1 },
});
