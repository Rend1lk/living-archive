import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { nameOf, useArchive } from '../lib/archive';
import { haptics } from '../lib/haptics';
import { useSound } from '../lib/sound';
import { colors, radius, space } from '../lib/theme';
import type { ArchiveName, Someone } from '../lib/types';
import { Press } from './motion';
import { PersonSheet } from './PersonSheet';
import { Portrait } from './Portrait';
import { Sheet } from './Sheet';
import { Card, IconButton, Row, T } from './ui';

type Props = { onBrand?: boolean; iconOnly?: boolean; /** Без «Примера»: туда нельзя записывать. */ ownOnly?: boolean };

/** Кнопка с именем открытого человека. Выбор другого в шторке. */
export function ArchiveSwitch({ onBrand, iconOnly, ownOnly }: Props) {
  const { archive, own, people, choose } = useArchive();
  const { stop } = useSound();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [next, setNext] = useState<ArchiveName | 'new' | null>(null);
  const current = ownOnly ? own : archive;
  const label = current === 'demo' ? 'Пример' : nameOf(people.find((p) => p.id === current));
  const hint = `Открыт архив: ${label}. Сменить`;
  const color = onBrand ? colors.onBrand : colors.brand;

  const pick = (name: ArchiveName | 'new') => {
    haptics.select();
    if (name !== current) {
      stop();
      setNext(name);
    }
    setOpen(false);
  };
  const about = (p: Someone) =>
    [p.stories ? `Рассказов: ${p.stories}` : 'Рассказов пока нет', p.hasVoice && 'есть голос', p.hasAvatar && 'есть аватар'].filter(Boolean).join(', ');

  return (
    <>
      {iconOnly
        ? <IconButton kind={onBrand ? 'onBrand' : 'quiet'} icon="swap-horizontal" label={hint} onPress={() => setOpen(true)} />
        : (
          <Press accessibilityLabel={hint} onPress={() => setOpen(true)} style={[styles.pill, onBrand && styles.onBrand]}>
            <T kind="label" numberOfLines={1} style={[styles.text, { color }]}>{label}</T>
            <Ionicons name="chevron-down" size={16} color={color} />
          </Press>
        )}
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={ownOnly ? 'Чей это рассказ' : 'С кем поговорить'}
        onClosed={() => {
          // Смена архива пересоздаёт экран, поэтому сначала даём шторке закрыться.
          if (next === 'new') setAdding(true);
          else if (next) choose(next);
          setNext(null);
        }}>
        <Card>
          {people.map((p, i) => (
            <Row
              key={p.id}
              first={!i}
              media={<Portrait person={p} size={40} />}
              title={nameOf(p)}
              value={about(p)}
              selected={p.id === current}
              end={p.id === current ? 'checkmark' : undefined}
              onPress={() => pick(p.id)}
            />
          ))}
          {!ownOnly && (
            <Row
              first={!people.length}
              icon="sparkles-outline"
              title="Пример"
              value="Вымышленный человек: посмотреть, как всё работает"
              selected={current === 'demo'}
              end={current === 'demo' ? 'checkmark' : undefined}
              onPress={() => pick('demo')}
            />
          )}
          <Row icon="person-add-outline" title="Добавить человека" onPress={() => pick('new')} />
        </Card>
      </Sheet>
      <PersonSheet open={adding} onClose={() => setAdding(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 44, maxWidth: 200, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 16, paddingRight: space.m,
    borderRadius: radius.full, backgroundColor: colors.brandSoft,
  },
  onBrand: { backgroundColor: colors.brandRaised },
  text: { fontSize: 15, flexShrink: 1 },
});
