import { StyleSheet, View } from 'react-native';

import { ArchiveSwitch } from '../../components/ArchiveSwitch';
import { Screen } from '../../components/Screen';
import { Button, StoryMedia, T } from '../../components/ui';
import { useArchive } from '../../lib/archive';
import { confirmDelete } from '../../lib/dialogs';
import { useSound } from '../../lib/sound';
import { colors } from '../../lib/theme';
import type { Story } from '../../lib/types';

const byYear = (a: Story, b: Story) => (parseInt(a.year, 10) || 9999) - (parseInt(b.year, 10) || 9999);

export default function StoriesScreen() {
  const { api, archive, state, error, reload } = useArchive();
  const { stop } = useSound();
  const stories = [...(state?.stories ?? [])].sort(byYear);
  const note = archive === 'demo'
    ? 'Это пример. Свои рассказы вы увидите в «Моём архиве».'
    : stories.length ? 'Архив отвечает на вопросы только тем, что записано здесь.' : 'Здесь появятся рассказы, которые вы запишете.';

  const remove = async (s: Story) => {
    if (!(await confirmDelete(`Удалить рассказ «${s.title}» вместе с записью и фото?`))) return;
    stop();
    await api.deleteStory(s.id);
    await reload();
  };

  return (
    <Screen>
      <ArchiveSwitch />
      <T kind="title">Рассказы</T>
      {state && <T kind="muted">{note}</T>}
      {!state && <T kind={error ? 'warning' : 'muted'}>{error ?? 'Открываю архив…'}</T>}
      {stories.map((s) => (
        <View key={s.id} style={styles.story}>
          <T kind="muted">{[s.year || 'Без даты', s.place].filter(Boolean).join(', ')}</T>
          <T kind="heading">{s.title}</T>
          <T kind="story">{s.text}</T>
          <StoryMedia title={s.title} photo={s.photo} audio={s.audio} />
          {archive === 'mine' && <Button kind="danger" style={styles.delete} title="Удалить рассказ" onPress={() => remove(s)} />}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  story: { gap: 10, paddingTop: 20, borderTopWidth: 1, borderTopColor: colors.line },
  delete: { alignSelf: 'flex-start' },
});
