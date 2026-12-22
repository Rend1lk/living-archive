import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { ArchiveSwitch } from '../../components/ArchiveSwitch';
import { Appear, Press, Skeleton } from '../../components/motion';
import { Screen } from '../../components/Screen';
import { StorySheet } from '../../components/StorySheet';
import { Button, Empty, T } from '../../components/ui';
import { useArchive } from '../../lib/archive';
import { confirmDelete, toast } from '../../lib/dialogs';
import { useDeleteStory } from '../../lib/queries';
import { useSound } from '../../lib/sound';
import { colors, fonts, radius, shadow, space } from '../../lib/theme';
import type { Story } from '../../lib/types';

const byYear = (a: Story, b: Story) => (parseInt(a.year, 10) || 9999) - (parseInt(b.year, 10) || 9999);

export default function StoriesScreen() {
  const { archive, state, error, reload } = useArchive();
  const { mutateAsync: deleteStory } = useDeleteStory();
  const { stop } = useSound();
  const [reading, setReading] = useState<Story | null>(null);
  const [open, setOpen] = useState(false);
  const stories = [...(state?.stories ?? [])].sort(byYear);
  const note = !stories.length ? undefined
    : archive === 'demo' ? 'Это пример. Свои рассказы вы увидите в «Моём архиве».'
    : 'Архив отвечает на вопросы только тем, что записано здесь.';

  const remove = async (s: Story) => {
    if (!(await confirmDelete(`Удалить рассказ «${s.title}» вместе с записью и фото?`))) return;
    stop();
    await deleteStory(s.id);
    setOpen(false);
    toast('Рассказ удалён');
  };

  return (
    <Screen title="Рассказы" subtitle={note} action={<ArchiveSwitch />} onRefresh={reload}>
      {!state && !error && [0, 1, 2, 3].map((i) => <Skeleton key={i} style={styles.ghost} />)}
      {!state && error && (
        <Empty icon="cloud-offline-outline" title="Архив не открылся" text={error} action={<Button title="Повторить" onPress={reload} />} />
      )}
      {state && !stories.length && (
        <Empty
          icon="book-outline"
          title="Здесь будут ваши рассказы"
          text="Ответьте голосом на один вопрос. Этого хватит, чтобы начать архив."
          action={<Button title="Записать первый" onPress={() => router.navigate('/record')} />}
        />
      )}
      {!!stories.length && (
        <View key={archive} style={styles.list}>
          {stories.map((s, i) => (
            <Appear key={s.id} index={i}>
              <StoryCard story={s} onPress={() => {
                setReading(s);
                setOpen(true);
              }} />
            </Appear>
          ))}
        </View>
      )}
      <StorySheet story={reading} open={open} onClose={() => setOpen(false)} onDelete={archive === 'mine' ? remove : undefined} />
    </Screen>
  );
}

function StoryCard({ story, onPress }: { story: Story; onPress: () => void }) {
  const { api } = useArchive();
  return (
    <Press accessibilityHint="Открыть рассказ" scaleTo={0.985} onPress={onPress} style={styles.card}>
      {story.photo && <Image source={{ uri: api.media(story.photo) }} style={styles.photo} />}
      <View style={styles.body}>
        <View style={styles.meta}>
          <T style={styles.year}>{story.year || 'Без даты'}</T>
          <T kind="caption" numberOfLines={1} style={styles.place}>{story.place}</T>
          {story.audio && <Ionicons name="mic" size={16} color={colors.brand} accessibilityLabel="Есть запись голоса" />}
        </View>
        <T kind="storyTitle">{story.title}</T>
        <T kind="muted" numberOfLines={2}>{story.text}</T>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.m },
  card: { overflow: 'hidden', borderRadius: radius.m, borderCurve: 'continuous', backgroundColor: colors.surface, ...shadow.card },
  photo: { width: '100%', aspectRatio: 16 / 9, backgroundColor: colors.sunken },
  body: { padding: 18, gap: 6 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  year: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.brand, fontVariant: ['tabular-nums'] },
  place: { flex: 1 },
  ghost: { height: 132, borderRadius: radius.m },
});
