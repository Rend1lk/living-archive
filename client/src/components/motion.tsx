import { type ReactNode, useEffect, useState } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Platform, Pressable, type PressableProps, type StyleProp, StyleSheet, type ViewStyle,
} from 'react-native';

import { colors, radius } from '../lib/theme';

export const nativeDriver = Platform.OS !== 'web';

export function useReduceMotion() {
  const [still, setStill] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, []);
  return still;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressProps = Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children?: ReactNode; scaleTo?: number };

/** Любой нажимаемый элемент: под пальцем чуть уменьшается и бледнеет. */
export function Press({ style, scaleTo = 0.97, onPressIn, onPressOut, ...props }: PressProps) {
  const [down] = useState(() => new Animated.Value(0));
  const still = useReduceMotion();
  const to = (toValue: number) =>
    Animated.spring(down, { toValue, speed: 40, bounciness: toValue ? 0 : 6, useNativeDriver: nativeDriver }).start();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...props}
      onPressIn={(e) => {
        to(1);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        to(0);
        onPressOut?.(e);
      }}
      style={[style, {
        opacity: down.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8], extrapolate: 'clamp' }),
        transform: [{ scale: still ? 1 : down.interpolate({ inputRange: [0, 1], outputRange: [1, scaleTo] }) }],
      }]}
    />
  );
}

/** Появление: проявляется и поднимается на несколько пикселей. index задаёт очередь в списке. */
export function Appear({ index = 0, style, children }: { index?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const [shown] = useState(() => new Animated.Value(0));
  const still = useReduceMotion();
  useEffect(() => {
    const run = Animated.timing(shown, {
      toValue: 1, duration: 320, delay: Math.min(index, 8) * 45, easing: Easing.out(Easing.cubic), useNativeDriver: nativeDriver,
    });
    run.start();
    return () => run.stop();
  }, [index, shown]);
  return (
    <Animated.View style={[style, {
      opacity: shown,
      transform: [{ translateY: still ? 0 : shown.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
    }]}>
      {children}
    </Animated.View>
  );
}

/** Место будущего содержимого, пока оно загружается. */
export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const [pulse] = useState(() => new Animated.Value(1));
  const still = useReduceMotion();
  useEffect(() => {
    if (still) return;
    const to = (toValue: number) =>
      Animated.timing(pulse, { toValue, duration: 750, easing: Easing.inOut(Easing.sin), useNativeDriver: nativeDriver });
    const run = Animated.loop(Animated.sequence([to(0.45), to(1)]));
    run.start();
    return () => run.stop();
  }, [pulse, still]);
  return <Animated.View style={[styles.skeleton, style, { opacity: pulse }]} />;
}

const styles = StyleSheet.create({
  skeleton: { height: 16, borderRadius: radius.s, backgroundColor: colors.sunken },
});
