import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
// Этот SafeAreaView, в отличие от обычного, знает высоту системной панели вкладок.
import { SafeAreaView as TabBarInset } from 'react-native-screens/experimental';

import { ArchiveSwitch } from '../../components/ArchiveSwitch';
import { Avatar, type AvatarEvent, type AvatarHandle } from '../../components/Avatar';
import { Button, Card, IconButton, StoryMedia, T } from '../../components/ui';
import { Wave } from '../../components/Wave';
import { useArchive } from '../../lib/archive';
import { notify } from '../../lib/dialogs';
import { useSound } from '../../lib/sound';
import { colors, fonts } from '../../lib/theme';
import type { Answer, Source, Story } from '../../lib/types';
import { useRecording } from '../../lib/useRecording';

const DEMO_QUESTIONS = [
  'Как ты познакомилась с дедушкой?', 'Как приготовить баурсаки?', 'О чём ты жалеешь?', 'Ты когда-нибудь летала в космос?',
];

/** При смене архива разговор начинается заново. */
export default function TalkScreen() {
  const { archive } = useArchive();
  return <Talk key={archive} />;
}

type Entry = { id: number; question: string; answer?: Answer; error?: string };

function Talk() {
  const { api, archive, state, error, reload } = useArchive();
  const { playing, speak, stop } = useSound();
  const [log, setLog] = useState<Entry[]>([]);
  const [question, setQuestion] = useState('');
  const [avatarOn, setAvatarOn] = useState(false);
  const [avatarReady, setAvatarReady] = useState(false);
  const [avatarTalking, setAvatarTalking] = useState(false);
  const avatar = useRef<AvatarHandle>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const lastTop = useRef(0);
  const asking = useRef(false);
  const focused = useRef(true);

  // Новый вопрос и ответ на него показываем с начала. Ждём, пока текст разместится на экране.
  const answered = log.at(-1)?.answer;
  useEffect(() => {
    if (!log.length) return;
    const timer = setTimeout(() => scroll.current?.scrollTo({ y: lastTop.current - 12, animated: true }), 120);
    return () => clearTimeout(timer);
  }, [log.length, answered]);

  const closeAvatar = useCallback(() => {
    setAvatarOn(false);
    setAvatarReady(false);
    setAvatarTalking(false);
  }, []);

  // Минуты аватара ограничены: уходим с экрана и сразу его выключаем.
  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => {
      focused.current = false;
      stop();
      closeAvatar();
    };
  }, [closeAvatar, stop]));

  const silence = () => {
    stop();
    if (avatarReady) avatar.current?.stop();
  };

  const say = (text: string) => {
    if (!focused.current) return;
    if (avatarReady) avatar.current?.speak(text);
    else speak(text);
  };

  const ask = async (raw: string) => {
    const q = raw.trim();
    if (!q || asking.current) return;
    asking.current = true;
    silence();
    setQuestion('');
    const id = Date.now();
    const history = log.flatMap((e) => (e.answer ? [{ question: e.question, answer: e.answer.answer }] : [])).slice(-4);
    const update = (patch: Partial<Entry>) => setLog((l) => l.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    setLog((l) => [...l, { id, question: q }]);
    try {
      const answer = await api.ask(archive, q, history);
      update({ answer });
      say(answer.answer);
    } catch (e) {
      update({ error: e instanceof Error ? e.message : 'Что-то пошло не так.' });
    } finally {
      asking.current = false;
    }
  };

  const [recognizing, setRecognizing] = useState(false);
  const mic = useRecording(60, async (uri) => {
    setRecognizing(true);
    try {
      const text = await api.transcribe(uri);
      if (text) ask(text);
      else notify('Не удалось разобрать речь. Попробуйте ещё раз.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Не удалось разобрать речь.');
    } finally {
      setRecognizing(false);
    }
  });

  const onAvatar = (e: AvatarEvent) => {
    if (e.type === 'ready') {
      stop();
      setAvatarReady(true);
    }
    if (e.type === 'talking') setAvatarTalking(true);
    if (e.type === 'silent') setAvatarTalking(false);
    if (e.type === 'closed' || e.type === 'failed') closeAvatar();
    if ((e.type === 'failed' || e.type === 'error') && e.message) notify(e.message);
  };

  if (!state) {
    return (
      <SafeAreaView style={[styles.fill, styles.center]}>
        <T kind={error ? 'warning' : 'muted'}>{error ?? 'Открываю архив…'}</T>
        {error && <Button title="Повторить" onPress={reload} />}
      </SafeAreaView>
    );
  }

  const { person, stories, services, hasVoice } = state;
  const talking = playing === 'speech' || avatarTalking;
  const suggestions = (archive === 'demo' ? DEMO_QUESTIONS : stories.slice(-4).map((s) => s.question || s.title))
    .filter((q) => !log.some((e) => e.question === q));
  const voiceNote = hasVoice ? 'Голос создан ИИ.' : 'Читает голос телефона, это не клон.';
  const answerNote = services.llm ? 'Ответы составляет ИИ только по рассказам из архива.' : 'Ответы показаны дословно из рассказов.';

  const send = () => ask(question);

  return (
    <KeyboardAvoidingView style={styles.fill} behavior="padding">
      <SafeAreaView style={styles.fill} edges={['top', 'left', 'right']}>
        <TabBarInset style={styles.fill} edges={{ bottom: true }}>
          <View style={styles.header}>
            <ArchiveSwitch />
            {avatarOn && (
              <View style={styles.video}>
                <Avatar ref={avatar} url={api.avatarPage(archive)} onEvent={onAvatar} />
              </View>
            )}
            <View style={styles.person}>
              {person.photo && !avatarOn && <Image source={{ uri: api.media(person.photo) }} style={styles.portrait} accessibilityLabel="Портрет" />}
              <View style={styles.grow}>
                <T kind="title">{person.name || 'Мой архив'}</T>
                <T kind="muted">{person.years || (person.name ? '' : 'Имя и портрет добавьте во вкладке «Владелец»')}</T>
              </View>
              {services.avatar && hasVoice && Platform.OS !== 'web' && (
                <IconButton
                  icon={avatarOn ? 'videocam-off-outline' : 'videocam-outline'}
                  label={!avatarOn ? 'Включить видеоаватар' : avatarReady ? 'Выключить аватар' : 'Отменить подключение аватара'}
                  onPress={() => (avatarOn ? closeAvatar() : setAvatarOn(true))}
                />
              )}
              {talking && <IconButton icon="stop" label="Остановить голос" onPress={silence} />}
            </View>
            {avatarOn && !avatarReady && <T kind="muted">Подключаю видеоаватар…</T>}
            {!avatarOn && <Wave active={talking} />}
          </View>

          <ScrollView
            ref={scroll}
            style={styles.grow}
            contentContainerStyle={styles.log}
            indicatorStyle="white"
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled">
            {log.map((e, i) => (
              <View key={e.id} onLayout={({ nativeEvent }) => {
                if (i === log.length - 1) lastTop.current = nativeEvent.layout.y;
              }}>
                <Exchange entry={e} stories={stories} />
              </View>
            ))}
            {!stories.length && <T kind="muted">В архиве пока нет рассказов. Запишите первый во вкладке «Записать».</T>}
            <View>
              {suggestions.map((q, i) => (
                <Pressable key={i} accessibilityRole="button" onPress={() => ask(q)} style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}>
                  <T style={styles.grow}>{q}</T>
                  <Ionicons name="arrow-forward" size={16} color={colors.soft} />
                </Pressable>
              ))}
            </View>
            <T kind="muted" style={styles.note}>{[person.fictional && 'Вымышленный персонаж для примера.', voiceNote, answerNote].filter(Boolean).join(' ')}</T>
          </ScrollView>

          <View style={styles.composer}>
            <TextInput
              style={styles.input}
              value={question}
              onChangeText={setQuestion}
              onSubmitEditing={send}
              maxLength={500}
              returnKeyType="send"
              keyboardAppearance="dark"
              accessibilityLabel="Ваш вопрос"
              placeholder={recognizing ? 'Распознаю…' : mic.recording ? 'Слушаю вас…' : 'Спросите о жизни, семье'}
              placeholderTextColor={colors.soft}
            />
            {services.stt && !question
              ? <IconButton icon={mic.recording ? 'stop' : 'mic'} label={mic.recording ? 'Закончить вопрос' : 'Спросить голосом'} kind="live" disabled={recognizing} onPress={mic.recording ? mic.stop : mic.start} />
              : <IconButton icon="arrow-up" label="Спросить" kind="primary" disabled={!question.trim()} onPress={send} />}
          </View>
        </TabBarInset>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

function Exchange({ entry: { question, answer, error }, stories }: { entry: Entry; stories: Story[] }) {
  return (
    <View style={styles.exchange}>
      <View style={styles.bubble}><T>{question}</T></View>
      {error && <T kind="warning">{error}</T>}
      {!answer && !error && <T kind="muted">Ищу в рассказах…</T>}
      {answer && (
        <>
          <T kind={answer.found ? 'story' : 'muted'}>{answer.answer}</T>
          {answer.warning && (
            <T kind="warning">{answer.warning} {answer.found ? 'Показан дословный рассказ.' : 'Простой поиск ответа не нашёл, попробуйте позже.'}</T>
          )}
          {answer.sources.map((s) => <SourceCard key={s.id} source={s} story={stories.find((x) => x.id === s.id)} />)}
        </>
      )}
    </View>
  );
}

function SourceCard({ source, story }: { source: Source; story?: Story }) {
  const [open, setOpen] = useState(false);
  if (!story) return null;
  const at = source.quote ? story.text.indexOf(source.quote) : -1;
  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} hitSlop={8} style={styles.source}>
        <T kind="muted" style={styles.grow}>Источник: {[story.title, story.year, story.place].filter(Boolean).join(', ')}</T>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.soft} />
      </Pressable>
      {open && (
        <T kind="story" style={styles.sourceText}>
          {at < 0 ? story.text : (
            <>
              {story.text.slice(0, at)}
              <T kind="story" style={[styles.sourceText, styles.mark]}>{source.quote}</T>
              {story.text.slice(at + source.quote.length)}
            </>
          )}
        </T>
      )}
      <StoryMedia title={story.title} photo={story.photo} audio={story.audio} />
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.ground },
  grow: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  header: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14, gap: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  person: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  portrait: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.card },
  video: { width: '100%', aspectRatio: 4 / 3, maxHeight: 300, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.card },
  log: { padding: 20, gap: 28 },
  exchange: { gap: 14 },
  bubble: { alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: colors.card, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18 },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  pressed: { opacity: 0.5 },
  note: { fontSize: 13, lineHeight: 19 },
  source: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sourceText: { fontSize: 16, lineHeight: 25 },
  mark: { backgroundColor: colors.mark },
  composer: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginVertical: 10, paddingLeft: 18, paddingRight: 5, height: 50, borderRadius: 25, backgroundColor: colors.card },
  input: { flex: 1, minWidth: 0, height: 50, color: colors.ink, fontFamily: fonts.regular, fontSize: 16 },
});
