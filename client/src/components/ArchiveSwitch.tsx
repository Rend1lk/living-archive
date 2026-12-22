import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { useArchive } from '../lib/archive';
import { haptics } from '../lib/haptics';
import { useSound } from '../lib/sound';
import { colors, radius, space } from '../lib/theme';
import type { ArchiveName } from '../lib/types';
import { Press } from './motion';
import { Sheet } from './Sheet';
import { Card, IconButton, Row, T } from './ui';

const OPTIONS: { name: ArchiveName; label: string; about: string }[] = [
  { name: 'demo', label: 'Пример', about: 'Вымышленный человек: посмотреть, как всё работает' },
  { name: 'mine', label: 'Мой архив', about: 'Рассказы, которые записали вы' },
];

/** Кнопка с названием открытого архива. Выбор другого в шторке. */
export function ArchiveSwitch({ onBrand, iconOnly }: { onBrand?: boolean; iconOnly?: boolean }) {
  const { archive, choose } = useArchive();
  const { stop } = useSound();
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState<ArchiveName | null>(null);
  const label = OPTIONS.find((o) => o.name === archive)?.label;
  const hint = `Открыт архив: ${label}. Сменить`;
  const color = onBrand ? colors.onBrand : colors.brand;

  return (
    <>
      {iconOnly
        ? <IconButton kind={onBrand ? 'onBrand' : 'quiet'} icon="swap-horizontal" label={hint} onPress={() => setOpen(true)} />
        : (
          <Press accessibilityLabel={hint} onPress={() => setOpen(true)} style={[styles.pill, onBrand && styles.onBrand]}>
            <T kind="label" style={[styles.text, { color }]}>{label}</T>
            <Ionicons name="chevron-down" size={16} color={color} />
          </Press>
        )}
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Чей архив открыть"
        onClosed={() => {
          // Смена архива пересоздаёт экран, поэтому сначала даём шторке закрыться.
          if (next) choose(next);
          setNext(null);
        }}>
        <Card>
          {OPTIONS.map((o, i) => (
            <Row
              key={o.name}
              first={!i}
              title={o.label}
              value={o.about}
              selected={o.name === archive}
              end={o.name === archive ? 'checkmark' : undefined}
              onPress={() => {
                haptics.select();
                if (o.name !== archive) {
                  stop();
                  setNext(o.name);
                }
                setOpen(false);
              }}
            />
          ))}
        </Card>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 16, paddingRight: space.m,
    borderRadius: radius.full, backgroundColor: colors.brandSoft,
  },
  onBrand: { backgroundColor: colors.brandRaised },
  text: { fontSize: 15 },
});
