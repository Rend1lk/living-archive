import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';

import { useArchive } from '../lib/archive';
import { colors, fonts, radius } from '../lib/theme';
import type { Person } from '../lib/types';
import { nativeDriver, useReduceMotion } from './motion';
import { T } from './ui';

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

/** Портрет или инициалы. Пока человек говорит, от портрета расходятся круги. */
export function Portrait({ person, size, talking = false }: { person: Pick<Person, 'name' | 'photo'>; size: number; talking?: boolean }) {
  const { api } = useArchive();
  const still = useReduceMotion();
  const [ring] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!talking || still) return;
    ring.setValue(0);
    const run = Animated.loop(Animated.timing(ring, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: nativeDriver }));
    run.start();
    return () => run.stop();
  }, [ring, still, talking]);

  const letters = initials(person.name);
  return (
    <View style={{ width: size, height: size }}>
      {talking && (
        <Animated.View style={[StyleSheet.absoluteFill, styles.ring, {
          opacity: still ? 1 : ring.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
          transform: [{ scale: still ? 1.08 : ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }],
        }]} />
      )}
      {person.photo
        ? <Image source={{ uri: api.media(person.photo) }} style={styles.face} accessibilityLabel="Портрет" />
        : (
          <View style={[styles.face, styles.blank]}>
            {letters
              ? <T maxFontSizeMultiplier={1} style={{ fontFamily: fonts.storyTitle, fontSize: size * 0.36, lineHeight: size * 0.5, color: colors.brand }}>{letters}</T>
              : <Ionicons name="person" size={size * 0.42} color={colors.brand} />}
          </View>
        )}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { borderRadius: radius.full, borderWidth: 2, borderColor: colors.onBrandSoft },
  face: { width: '100%', height: '100%', borderRadius: radius.full, backgroundColor: colors.brandSoft },
  blank: { alignItems: 'center', justifyContent: 'center' },
});
