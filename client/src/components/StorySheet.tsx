import { Image, StyleSheet, View } from 'react-native';

import { useArchive } from '../lib/archive';
import { useSound } from '../lib/sound';
import { colors, radius, space } from '../lib/theme';
import type { Story } from '../lib/types';
import { Sheet } from './Sheet';
import { Button, Card, IconButton, T } from './ui';
import { Wave } from './Wave';

export const storyMeta = (s: Story) => [s.year || 'Без даты', s.place].filter(Boolean).join(', ');

type Props = {
  /** Остаётся заданным, пока шторка уезжает. */
  story: Story | null;
  open: boolean;
  /** Место, на котором построен ответ: выделяется в тексте. */
  quote?: string;
  onClose: () => void;
  onDelete?: (story: Story) => Promise<void>;
};

/** Рассказ целиком: фото, оригинальная запись, текст. */
export function StorySheet({ story, open, quote, onClose, onDelete }: Props) {
  const { api } = useArchive();
  const { playing, stop } = useSound();
  if (!story) return null;
  const at = quote ? story.text.indexOf(quote) : -1;
  const close = () => {
    if (story.audio && playing === story.audio) stop();
    onClose();
  };
  return (
    <Sheet open={open} onClose={close} title={storyMeta(story)}>
      <T kind="storyTitle" accessibilityRole="header" style={styles.title}>{story.title}</T>
      {story.photo && <Image source={{ uri: api.media(story.photo) }} style={styles.photo} accessibilityLabel={`Фотография к рассказу «${story.title}»`} />}
      {story.audio && <Original audio={story.audio} />}
      <T kind="story" selectable>
        {at < 0 || !quote ? story.text : (
          <>
            {story.text.slice(0, at)}
            <T kind="story" style={styles.mark}>{quote}</T>
            {story.text.slice(at + quote.length)}
          </>
        )}
      </T>
      {!!story.question && story.question !== story.title && <T kind="muted">Ответ на вопрос «{story.question}»</T>}
      {onDelete && <Button kind="danger" icon="trash-outline" title="Удалить рассказ" onPress={() => onDelete(story)} />}
    </Sheet>
  );
}

function Original({ audio }: { audio: string }) {
  const { playing, playFile, stop } = useSound();
  const on = playing === audio;
  return (
    <Card style={styles.player}>
      <IconButton kind="primary" icon={on ? 'stop' : 'play'} label={on ? 'Остановить запись' : 'Слушать оригинал'} onPress={() => (on ? stop() : playFile(audio))} />
      <View style={styles.grow}>
        <T kind="label">Оригинальная запись</T>
        <T kind="caption">{on ? 'Звучит живой голос' : 'Живой голос рассказчика'}</T>
      </View>
      <Wave active={on} color={colors.brand} height={28} bars={7} />
    </Card>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  title: { fontSize: 27, lineHeight: 35 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.m, backgroundColor: colors.sunken },
  player: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, paddingRight: space.l },
  mark: { backgroundColor: colors.mark },
});
