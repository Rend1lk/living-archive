import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { radius } from '../lib/theme';
import { nativeDriver, useReduceMotion } from './motion';

type Props = { active: boolean; color: string; height?: number; bars?: number };

/** Волна оживает, пока звучит голос. */
export function Wave({ active, color, height = 40, bars: count = 27 }: Props) {
  const [bars] = useState(() => Array.from({ length: count }, () => new Animated.Value(0.15)));
  const still = useReduceMotion();

  useEffect(() => {
    const to = (bar: Animated.Value, toValue: number, duration: number) =>
      Animated.timing(bar, { toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: nativeDriver });
    const run = Animated.parallel(bars.map((bar, i) => {
      if (!active || still) return to(bar, active ? 0.6 : 0.15, 250);
      const peak = 0.4 + 0.6 * Math.abs(Math.sin(i * 1.7));
      return Animated.loop(Animated.sequence([to(bar, peak, 240 + (i % 5) * 60), to(bar, 0.2, 240 + (i % 4) * 70)]));
    }));
    run.start();
    return () => run.stop();
  }, [active, bars, still]);

  return (
    <View style={[styles.row, { height }]} accessible={false} importantForAccessibility="no-hide-descendants">
      {bars.map((bar, i) => (
        <Animated.View
          key={i}
          style={[styles.bar, {
            backgroundColor: color,
            height: height * (0.3 + 0.7 * Math.sin((Math.PI * (i + 0.5)) / count)),
            transform: [{ scaleY: bar }],
          }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  bar: { width: 3, borderRadius: radius.full },
});
