import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';

import { colors } from '../lib/theme';

const BARS = 27;

/** Волна оживает, пока звучит голос. */
export function Wave({ active }: { active: boolean }) {
  const [bars] = useState(() => Array.from({ length: BARS }, () => new Animated.Value(0.15)));
  const [still, setStill] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill);
  }, []);

  useEffect(() => {
    const to = (bar: Animated.Value, toValue: number, duration: number) =>
      Animated.timing(bar, { toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== 'web' });
    const run = Animated.parallel(bars.map((bar, i) => {
      if (!active || still) return to(bar, active ? 0.6 : 0.15, 250);
      const peak = 0.4 + 0.6 * Math.abs(Math.sin(i * 1.7));
      return Animated.loop(Animated.sequence([to(bar, peak, 240 + (i % 5) * 60), to(bar, 0.2, 240 + (i % 4) * 70)]));
    }));
    run.start();
    return () => run.stop();
  }, [active, bars, still]);

  return (
    <View style={styles.row} accessible={false} importantForAccessibility="no-hide-descendants">
      {bars.map((bar, i) => (
        <Animated.View
          key={i}
          style={[styles.bar, { height: 10 + 38 * Math.sin((Math.PI * (i + 0.5)) / BARS), transform: [{ scaleY: bar }] }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 48 },
  bar: { width: 3, borderRadius: 1.5, backgroundColor: colors.accent },
});
