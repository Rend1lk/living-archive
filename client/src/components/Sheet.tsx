import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  Animated, Easing, KeyboardAvoidingView, Modal, PanResponder, Pressable, ScrollView, StyleSheet, useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, space } from '../lib/theme';
import { nativeDriver, useReduceMotion } from './motion';
import { IconButton, T } from './ui';

type Props = {
  open: boolean;
  onClose: () => void;
  /** Когда шторка уже уехала. */
  onClosed?: () => void;
  title: string;
  children: ReactNode;
};

/**
 * Шторка снизу. Это не отдельный маршрут: открытый маршрут снимает фокус с экрана,
 * а от этого замолкает голос и отменяется запись.
 */
export function Sheet({ open, onClose, onClosed, title, children }: Props) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useReduceMotion();
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  const [shown] = useState(() => new Animated.Value(0));
  const [drag] = useState(() => new Animated.Value(0));
  const latest = useRef({ onClose, onClosed });
  useEffect(() => {
    latest.current = { onClose, onClosed };
  });

  useEffect(() => {
    if (!mounted) return;
    if (open) drag.setValue(0);
    const run = Animated.timing(shown, {
      toValue: open ? 1 : 0,
      duration: open ? 380 : 220,
      easing: open ? Easing.bezier(0.2, 0.9, 0.25, 1) : Easing.in(Easing.quad),
      useNativeDriver: nativeDriver,
    });
    run.start(({ finished }) => {
      if (!finished || open) return;
      setMounted(false);
      latest.current.onClosed?.();
    });
    return () => run.stop();
  }, [drag, mounted, open, shown]);

  const [pan] = useState(() => {
    const back = () => Animated.spring(drag, { toValue: 0, bounciness: 0, useNativeDriver: nativeDriver }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && g.dy > Math.abs(g.dx),
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => (g.dy > 110 || g.vy > 0.8 ? latest.current.onClose() : back()),
      onPanResponderTerminate: back,
    });
  });

  if (!mounted) return null;
  const slide = shown.interpolate({ inputRange: [0, 1], outputRange: [still ? 0 : height, 0] });
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: shown.interpolate({ inputRange: [0, 1], outputRange: [0, 0.5] }) }]} />
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        {/* Для скринридера и клавиатуры есть кнопка «Закрыть». */}
        <Pressable accessible={false} tabIndex={-1} importantForAccessibility="no" onPress={onClose} style={styles.backdrop} />
        <Animated.View
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          style={[styles.sheet, { maxHeight: height - insets.top - space.l, opacity: still ? shown : 1, transform: [{ translateY: Animated.add(slide, drag) }] }]}>
          <View {...pan.panHandlers}>
            <View style={styles.grabber} />
            <View style={styles.header}>
              <T kind="heading" style={styles.fill}>{title}</T>
              <IconButton icon="close" label="Закрыть" onPress={onClose} />
            </View>
          </View>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.l }]}
            keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { flex: 1, outlineStyle: 'solid', outlineWidth: 0 },
  scrim: { backgroundColor: colors.scrim },
  sheet: {
    width: '100%', maxWidth: 640, alignSelf: 'center', overflow: 'hidden', backgroundColor: colors.ground,
    borderTopLeftRadius: radius.l, borderTopRightRadius: radius.l, borderCurve: 'continuous',
  },
  grabber: { alignSelf: 'center', width: 36, height: 5, borderRadius: radius.full, marginTop: space.s, backgroundColor: colors.handle },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingLeft: space.l, paddingRight: space.m, paddingTop: space.s, paddingBottom: space.m },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { paddingHorizontal: space.l, gap: space.l },
});
