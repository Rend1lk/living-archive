import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useArchive } from '../lib/archive';
import { useSound } from '../lib/sound';
import { colors, fonts } from '../lib/theme';
import type { ArchiveName } from '../lib/types';

const OPTIONS: [ArchiveName, string][] = [['demo', 'Пример'], ['mine', 'Мой архив']];

export function ArchiveSwitch() {
  const { archive, choose } = useArchive();
  const { stop } = useSound();
  return (
    <View style={styles.box} accessibilityRole="tablist">
      {OPTIONS.map(([name, label]) => (
        <Pressable
          key={name}
          accessibilityRole="tab"
          accessibilityState={{ selected: archive === name }}
          onPress={() => {
            stop();
            choose(name);
          }}
          style={[styles.item, archive === name && styles.active]}>
          <Text style={[styles.text, archive === name && styles.activeText]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: 12, padding: 3 },
  item: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  active: { backgroundColor: colors.raised },
  text: { fontFamily: fonts.regular, fontSize: 15, color: colors.soft },
  activeText: { fontFamily: fonts.bold, color: colors.ink },
});
