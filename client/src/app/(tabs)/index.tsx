import Ionicons from '@expo/vector-icons/Ionicons';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard, KeyboardAvoidingView, ScrollView, type ScrollViewInstance, StyleSheet, TextInput, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
// Этот SafeAreaView, в отличие от обычного, знает высоту системной панели вкладок.
import { SafeAreaView as TabBarInset } from 'react-native-screens/experimental';

import { ArchiveSwitch } from '../../components/ArchiveSwitch';
import { avatarSupported } from '../../components/Avatar';
import { Call } from '../../components/Call';
import { Appear, Press, Skeleton } from '../../components/motion';
import { Portrait } from '../../components/Portrait';
import { storyMeta, StorySheet } from '../../components/StorySheet';
import { Button, Card, Empty, IconButton, Row, T } from '../../components/ui';
import { Wave } from '../../components/Wave';
import { useArchive } from '../../lib/archive';
import { notify } from '../../lib/dialogs';
import { haptics } from '../../lib/haptics';
import { useAsk, useTranscribe } from '../../lib/queries';
import { useSound } from '../../lib/sound';
import { colors, fonts, radius, shadow, space } from '../../lib/theme';
import type { Answer, Source, Story } from '../../lib/types';
import { useKeyboardOpen } from '../../lib/useKeyboardOpen';
import { clock, useRecording } from '../../lib/useRecording';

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
  const { mutateAsync: askArchive } = useAsk();
  const { mutateAsync: transcribe, isPending: recognizing } = useTranscribe();
  const [log, setLog] = useState<Entry[]>([]);
  const [question, setQuestion] = useState('');
  const [reading, setReading] = useState<{ story: Story; quote: string } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const { top } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const isFocused = useIsFocused();
  const keyboard = useKeyboardOpen();
  const [call, setCall] = useState<{ micOn: boolean } | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const lastTop = useRef(0);
  const asking = useRef(false);
  // Ответ звучит здесь, только если экран открыт и не идёт звонок: там говорит аватар.
  const aloud = useRef(true);

  // Новый вопрос и ответ на него показываем с начала. Ждём, пока текст разместится на экране.
  const answered = log.at(-1)?.answer;
  useEffect(() => {
    if (!log.length) return;
    const timer = setTimeout(() => scroll.current?.scrollTo({ y: lastTop.current - 12, animated: true }), 120);
    return () => clearTimeout(timer);
  }, [log.length, answered]);

  useFocusEffect(useCallback(() => {
    aloud.current = true;
    return () => {
      aloud.current = false;
      stop();
      setCall(null);
    };
  }, [stop]));

  /** Вопрос и ответ попадают в разговор, откуда бы ни спросили: с экрана или из звонка. */
  const ask = async (q: string): Promise<{ answer?: Answer; error?: string }> => {
    if (asking.current) return { error: 'Ещё ищу ответ на прошлый вопрос.' };
    asking.current = true;
    stop();
    const id = Date.now();
    const history = log.flatMap((e) => (e.answer ? [{ question: e.question, answer: e.answer.answer }] : [])).slice(-4);
    const update = (patch: Partial<Entry>) => setLog((l) => l.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    setLog((l) => [...l, { id, question: q }]);
    try {
      const answer = await askArchive({ archive, question: q, history });
      update({ answer });
      return { answer };
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Что-то пошло не так.';
      update({ error: message });
      return { error: message };
    } finally {
      asking.current = false;
    }
  };

  const askAloud = async (raw: string) => {
    const q = raw.trim();
    if (!q || asking.current) return;
    setQuestion('');
    const { answer } = await ask(q);
    if (answer && aloud.current) speak(answer.answer);
  };

  const mic = useRecording(60, async (uri) => {
    try {
      const text = await transcribe(uri);
      if (text) askAloud(text);
      else notify('Не удалось разобрать речь. Попробуйте ещё раз.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Не удалось разобрать речь.');
    }
  });

  const startCall = async () => {
    Keyboard.dismiss();
    aloud.current = false;
    stop();
    mic.cancel();
    // Разрешение спрашиваем заранее: системное окно сворачивает приложение, а это завершает звонок.
    const { granted } = await requestRecordingPermissionsAsync().catch(() => ({ granted: false }));
    setCall({ micOn: granted });
  };
  const endCall = () => {
    aloud.current = true;
    setCall(null);
  };

  if (!state) {
    return (
      <View style={styles.fill}>
        {isFocused && <StatusBar style="light" />}
        <View style={[styles.stage, { paddingTop: top + space.s }]}>
          <View style={styles.bar}><ArchiveSwitch onBrand /></View>
          {!error && (
            <View style={styles.hero}>
              <Skeleton style={styles.ghostFace} />
              <Skeleton style={styles.ghostName} />
            </View>
          )}
        </View>
        {error
          ? <Empty icon="cloud-offline-outline" title="Архив не открылся" text={error} action={<Button title="Повторить" onPress={reload} />} />
          : <View style={styles.log}>{[0, 1, 2].map((i) => <Skeleton key={i} style={styles.ghostRow} />)}</View>}
      </View>
    );
  }

  const { person, stories, services, hasVoice, hasAvatar } = state;
  const talking = playing === 'speech';
  const compact = !!log.length || keyboard;
  const suggestions = (archive === 'demo' ? DEMO_QUESTIONS : stories.slice(-4).map((s) => s.question || s.title))
    .filter((q) => !log.some((e) => e.question === q));
  const voiceNote = hasVoice ? 'Голос создан ИИ.' : 'Читает голос телефона, это не клон.';
  const answerNote = services.llm ? 'Отвечает ИИ: по рассказам из архива, а если их не хватает, от себя.' : 'Ответы показаны дословно из рассказов.';
  const name = person.name || 'Мой архив';

  const send = () => askAloud(question);
  const toggleMic = () => {
    haptics.record();
    if (mic.recording) mic.stop();
    else mic.start();
  };
  const read = (story: Story, quote: string) => {
    Keyboard.dismiss();
    setReading({ story, quote });
    setSheetOpen(true);
  };

  const actions = (
    <>
      {services.avatar && hasAvatar && hasVoice && avatarSupported && (
        <IconButton kind="onBrand" icon="videocam-outline" label="Позвонить по видео" onPress={startCall} />
      )}
      {talking && <IconButton kind="onBrand" icon="volume-mute-outline" label="Остановить голос" onPress={stop} />}
    </>
  );

  return (
    <KeyboardAvoidingView style={styles.fill} behavior="padding">
      {isFocused && <StatusBar style="light" />}
      <View style={[styles.stage, { paddingTop: top + space.s }]}>
        <View style={styles.bar}>
          {compact && <Portrait person={person} size={44} talking={talking} />}
          {compact ? (
            <View style={styles.grow}>
              <T kind="label" numberOfLines={1} style={styles.onBrand}>{name}</T>
              {talking
                ? <Wave active color={colors.onBrandSoft} height={19} bars={14} />
                : !!person.years && <T kind="caption" numberOfLines={1} style={styles.onBrandSoft}>{person.years}</T>}
            </View>
          ) : <ArchiveSwitch onBrand />}
          {!compact && <View style={styles.grow} />}
          {actions}
          {compact && <ArchiveSwitch onBrand iconOnly />}
        </View>
        {!compact && (
          <Appear style={styles.hero}>
            <Portrait person={person} size={height < 720 ? 84 : 116} talking={talking} />
            <View style={styles.names}>
              <T kind="title" style={[styles.onBrand, styles.centered]}>{name}</T>
              {!!person.years && <T kind="muted" style={[styles.onBrandSoft, styles.centered]}>{person.years}</T>}
            </View>
            {!person.name && (
              <Press onPress={() => router.navigate('/person')} style={styles.link}>
                <T kind="label" style={styles.onBrand}>Добавить имя и портрет</T>
                <Ionicons name="arrow-forward" size={18} color={colors.onBrand} />
              </Press>
            )}
          </Appear>
        )}
      </View>

      <SafeAreaView style={styles.fill} edges={['left', 'right']}>
        <TabBarInset style={styles.fill} edges={{ bottom: !keyboard }}>
          <ScrollView
            ref={scroll}
            style={styles.grow}
            contentContainerStyle={styles.log}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled">
            {log.map((e, i) => (
              <View key={e.id} onLayout={({ nativeEvent }) => {
                if (i === log.length - 1) lastTop.current = nativeEvent.layout.y;
              }}>
                <Exchange entry={e} stories={stories} onRead={read} />
              </View>
            ))}
            {!stories.length && (
              <Empty
                icon="mic-outline"
                title="Архив пока молчит"
                text="Запишите первый рассказ, и по нему можно будет задавать вопросы."
                action={<Button title="Записать рассказ" onPress={() => router.navigate('/record')} />}
              />
            )}
            {!!suggestions.length && (
              <Appear index={1} style={styles.suggestions}>
                <T kind="label" style={styles.soft}>{log.length ? 'Можно спросить ещё' : 'С чего начать разговор'}</T>
                <Card>
                  {suggestions.map((q, i) => <Row key={i} first={!i} title={q} end="arrow-up-outline" onPress={() => askAloud(q)} />)}
                </Card>
              </Appear>
            )}
            <T kind="caption" style={styles.centered}>{[person.fictional && 'Вымышленный персонаж для примера.', voiceNote, answerNote].filter(Boolean).join(' ')}</T>
          </ScrollView>

          <View style={[styles.composer, mic.recording && styles.composerLive]}>
            {mic.recording ? (
              <View style={styles.listening} accessibilityLiveRegion="polite">
                <Wave active color={colors.live} height={24} bars={12} />
                <T kind="label" style={styles.grow}>Слушаю вас</T>
                <T kind="muted" style={styles.time}>{clock(mic.seconds)}</T>
              </View>
            ) : (
              <TextInput
                style={styles.input}
                value={question}
                onChangeText={setQuestion}
                onSubmitEditing={send}
                maxLength={500}
                returnKeyType="send"
                selectionColor={colors.brand}
                cursorColor={colors.brand}
                accessibilityLabel="Ваш вопрос"
                placeholder={recognizing ? 'Распознаю…' : 'Спросите о жизни, семье'}
                placeholderTextColor={colors.hint}
              />
            )}
            {services.stt && !question
              ? <IconButton icon={mic.recording ? 'stop' : 'mic'} label={mic.recording ? 'Закончить вопрос' : 'Спросить голосом'} kind="live" disabled={recognizing} onPress={toggleMic} />
              : <IconButton icon="arrow-up" label="Спросить" kind="primary" disabled={!question.trim()} onPress={send} />}
          </View>
        </TabBarInset>
      </SafeAreaView>
      {call && (
        <Call person={person} url={api.avatarPage(archive)} canListen={services.stt} micOn={call.micOn} ask={ask} onClose={endCall} />
      )}
      <StorySheet story={reading?.story ?? null} quote={reading?.quote} open={sheetOpen} onClose={() => setSheetOpen(false)} />
    </KeyboardAvoidingView>
  );
}

type ExchangeProps = { entry: Entry; stories: Story[]; onRead: (story: Story, quote: string) => void };

function Exchange({ entry: { question, answer, error }, stories, onRead }: ExchangeProps) {
  return (
    <View style={styles.exchange}>
      <Appear style={styles.bubble}><T style={styles.onBrand}>{question}</T></Appear>
      {error && <T kind="warning" accessibilityLiveRegion="polite">{error}</T>}
      {!answer && !error && (
        <View style={styles.searching} accessibilityLabel="Ищу в рассказах">
          <Skeleton style={styles.ghostLine} />
          <Skeleton style={[styles.ghostLine, styles.ghostShort]} />
          <T kind="caption">Ищу в рассказах…</T>
        </View>
      )}
      {answer && (
        <Appear style={styles.answer}>
          <T kind={answer.found ? 'story' : 'body'} selectable style={!answer.found && styles.soft}>{answer.answer}</T>
          {answer.invented && <T kind="caption">Этого нет в рассказах, ИИ ответил от себя.</T>}
          {answer.warning && (
            <T kind="warning">{answer.warning} {answer.found ? 'Показан дословный рассказ.' : 'Простой поиск ответа не нашёл, попробуйте позже.'}</T>
          )}
          {answer.sources.map((s) => (
            <SourceCard key={s.id} source={s} story={stories.find((x) => x.id === s.id)} onRead={onRead} />
          ))}
        </Appear>
      )}
    </View>
  );
}

/** Из какого рассказа взят ответ. Нажатие открывает рассказ с выделенной цитатой. */
function SourceCard({ source, story, onRead }: { source: Source; story?: Story; onRead: ExchangeProps['onRead'] }) {
  const { playing, playFile, stop } = useSound();
  if (!story) return null;
  const { audio } = story;
  const on = !!audio && playing === audio;
  return (
    <Card style={styles.source}>
      <Press accessibilityLabel={`Источник: ${story.title}. Открыть рассказ`} scaleTo={0.985} onPress={() => onRead(story, source.quote)} style={styles.sourceBody}>
        <Ionicons name="book-outline" size={20} color={colors.brand} />
        <View style={styles.grow}>
          <T kind="label">{story.title}</T>
          <T kind="caption">{storyMeta(story)}</T>
        </View>
        {!audio && <Ionicons name="chevron-forward" size={18} color={colors.soft} />}
      </Press>
      {audio && <IconButton icon={on ? 'stop' : 'play'} label={on ? 'Остановить запись' : 'Слушать оригинал'} onPress={() => (on ? stop() : playFile(audio))} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.ground },
  grow: { flex: 1 },
  centered: { textAlign: 'center' },
  soft: { color: colors.soft },
  onBrand: { color: colors.onBrand },
  onBrandSoft: { color: colors.onBrandSoft },
  stage: {
    paddingHorizontal: space.l, paddingBottom: space.m, gap: space.m, backgroundColor: colors.brand,
    borderBottomLeftRadius: radius.l, borderBottomRightRadius: radius.l, borderCurve: 'continuous',
  },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 48 },
  hero: { alignItems: 'center', gap: 16, paddingBottom: space.m },
  names: { gap: space.xs },
  link: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 44, paddingHorizontal: space.l, borderRadius: radius.full, backgroundColor: colors.brandRaised },
  log: { padding: space.l, paddingTop: 24, gap: space.xl, width: '100%', maxWidth: 680, alignSelf: 'center' },
  suggestions: { gap: space.m },
  exchange: { gap: space.l },
  bubble: {
    alignSelf: 'flex-end', maxWidth: '85%', paddingHorizontal: 16, paddingVertical: 10,
    borderRadius: radius.m, borderBottomRightRadius: 6, backgroundColor: colors.brand,
  },
  answer: { gap: 16 },
  searching: { gap: 10 },
  source: { flexDirection: 'row', alignItems: 'center', paddingRight: space.m },
  sourceBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 64, paddingLeft: 16, paddingVertical: space.m },
  composer: {
    flexDirection: 'row', alignItems: 'center', gap: space.s, marginHorizontal: space.m, marginVertical: space.s,
    paddingLeft: space.l, paddingRight: 5, minHeight: 54, borderRadius: radius.full, backgroundColor: colors.surface, ...shadow.float,
  },
  composerLive: { backgroundColor: colors.liveSoft },
  listening: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.m },
  time: { fontVariant: ['tabular-nums'] },
  input: { flex: 1, minWidth: 0, height: 54, color: colors.ink, fontFamily: fonts.regular, fontSize: 16 },
  ghostFace: { width: 116, height: 116, borderRadius: radius.full, backgroundColor: colors.brandRaised },
  ghostName: { width: 180, height: 26, backgroundColor: colors.brandRaised },
  ghostRow: { height: 56 },
  ghostLine: { width: '92%' },
  ghostShort: { width: '64%' },
});
