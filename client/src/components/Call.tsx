import Ionicons from '@expo/vector-icons/Ionicons';
import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated, AppState, Keyboard, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { nameOf } from '../lib/archive';
import { haptics } from '../lib/haptics';
import { useTranscribe } from '../lib/queries';
import { colors, fonts, radius, space } from '../lib/theme';
import type { Answer, Person } from '../lib/types';
import { useKeyboardOpen } from '../lib/useKeyboardOpen';
import { useListening } from '../lib/useListening';
import { clock } from '../lib/useRecording';
import { Avatar, type AvatarEvent, type AvatarHandle } from './Avatar';
import { Appear, nativeDriver, Press } from './motion';
import { Portrait } from './Portrait';
import { Button, IconButton, type IconName, T } from './ui';
import { Wave } from './Wave';

type Phase = 'connecting' | 'listening' | 'thinking' | 'speaking';
type Line = { question?: string; answer?: string; error?: string };

// Минуты аватара ограничены: в тишине звонок завершается сам.
const SILENCE = 60_000;
const WARNING = 15_000;
const CONNECT = 40_000;
// Так распознавание «слышит» шум и тишину.
const NOISE = /^\W*(продолжение следует|субтитры|редактор субтитров|спасибо за просмотр)/i;

type Props = {
  person: Person;
  url: string;
  canListen: boolean;
  micOn: boolean;
  ask: (question: string) => Promise<{ answer?: Answer; error?: string }>;
  onClose: () => void;
};

/** Видеозвонок на весь экран. Modal, а не маршрут: разговор под ним продолжает тот же экран. */
export function Call(props: Props) {
  const [attempt, setAttempt] = useState(0);
  const [ended, setEnded] = useState<string | null>(null);
  const redial = () => {
    setEnded(null);
    setAttempt((n) => n + 1);
  };
  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" statusBarTranslucent navigationBarTranslucent onRequestClose={props.onClose}>
      <StatusBar style="light" />
      {ended === null
        ? <Live key={attempt} {...props} onDrop={setEnded} />
        : (
          <View style={[styles.fill, styles.center]}>
            <Portrait person={props.person} size={132} />
            <T kind="title" style={styles.light}>{nameOf(props.person)}</T>
            <T style={styles.reason} accessibilityLiveRegion="polite">{ended}</T>
            <View style={styles.after}>
              <Button title="Позвонить снова" icon="videocam-outline" kind="quiet" onPress={redial} />
              <Button title="Вернуться к разговору" onPress={props.onClose} />
            </View>
          </View>
        )}
    </Modal>
  );
}

function Live({ person, url, canListen, micOn, ask, onClose, onDrop }: Props & { onDrop: (reason: string) => void }) {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const keyboard = useKeyboardOpen();
  const { mutateAsync: transcribe } = useTranscribe();
  const [phase, setPhase] = useState<Phase>('connecting');
  const [mic, setMic] = useState(canListen && micOn);
  const [captions, setCaptions] = useState(true);
  const [line, setLine] = useState<Line | null>(null);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [fading, setFading] = useState(false);
  const avatar = useRef<AvatarHandle>(null);
  const now = useRef<Phase>('connecting');
  const turn = useRef(0);
  const active = useRef(0);

  const go = (next: Phase) => {
    now.current = next;
    active.current = Date.now();
    setPhase(next);
  };

  const submit = async (question: string) => {
    const id = ++turn.current;
    if (now.current === 'speaking') avatar.current?.stop();
    go('thinking');
    setLine({ question });
    const { answer, error } = await ask(question);
    if (id !== turn.current) return;
    setLine({ question, answer: answer?.answer, error });
    if (answer) avatar.current?.speak(answer.answer);
    else go('listening');
  };

  const { hearing } = useListening(phase === 'listening' && mic && !typing, async (uri) => {
    const id = ++turn.current;
    const since = active.current;
    go('thinking');
    try {
      const heard = await transcribe(uri);
      if (id !== turn.current) return;
      if (heard && !NOISE.test(heard)) return submit(heard);
      go('listening');
      active.current = since; // шум не продлевает звонок
    } catch (e) {
      if (id !== turn.current) return;
      setLine({ error: e instanceof Error ? e.message : 'Не удалось разобрать речь.' });
      go('listening');
      active.current = since;
    }
  }, () => setMic(false));

  const onAvatar = ({ type, message }: AvatarEvent) => {
    if (type === 'ready' && now.current === 'connecting') {
      haptics.success();
      go('listening');
    }
    if (type === 'talking' && now.current === 'thinking') go('speaking');
    if (type === 'silent' && now.current === 'speaking') go('listening');
    if (type === 'error') {
      setLine((l) => ({ ...l, error: message }));
      go('listening');
    }
    if (type === 'closed' || type === 'failed') onDrop(message || 'Связь прервалась.');
  };

  // Ответ, который пришёл после конца звонка, уже никому не нужен.
  useEffect(() => () => void turn.current++, []);

  const drop = useRef(onDrop);
  const handle = useRef(onAvatar);
  useEffect(() => {
    drop.current = onDrop;
    handle.current = onAvatar;
  });
  // Постоянная ссылка: видео не перерисовывается вместе с экраном.
  const onEvent = useCallback((e: AvatarEvent) => handle.current(e), []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') drop.current('Звонок завершён: приложение свернули.');
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (phase !== 'connecting') return;
    const timer = setTimeout(() => drop.current('Не удалось подключиться. Проверьте интернет и попробуйте снова.'), CONNECT);
    return () => clearTimeout(timer);
  }, [phase]);

  const idle = phase === 'listening' && !hearing;
  useEffect(() => {
    if (!idle) return;
    const left = Math.max(SILENCE - (Date.now() - active.current), 5000);
    const warn = setTimeout(() => setFading(true), Math.max(left - WARNING, 0));
    const end = setTimeout(() => drop.current('Звонок завершён: минуту было тихо.'), left);
    return () => {
      clearTimeout(warn);
      clearTimeout(end);
      setFading(false);
    };
  }, [idle, text]);

  const connected = phase !== 'connecting';
  const speaking = phase === 'speaking';
  const canSend = !!text.trim() && (phase === 'listening' || speaking);
  const send = () => {
    if (!canSend) return;
    Keyboard.dismiss();
    setText('');
    submit(text.trim());
  };
  const interrupt = () => {
    if (keyboard) return Keyboard.dismiss();
    if (!speaking) return;
    haptics.select();
    avatar.current?.stop();
    go('listening');
  };
  const status = {
    connecting: 'Соединяю…',
    listening: fading ? 'Скоро завершу звонок: тихо' : mic ? 'Слушаю вас' : 'Микрофон выключен',
    thinking: 'Вспоминаю…',
    speaking: 'Коснитесь, чтобы перебить',
  }[phase];
  const name = nameOf(person);

  return (
    <View style={styles.fill}>
      <Avatar ref={avatar} url={url} onEvent={onEvent} />
      <Cover hidden={connected}>
        <Portrait person={person} size={132} talking />
        <T kind="title" style={styles.light}>{name}</T>
        <T style={styles.faint} accessibilityLiveRegion="polite">Соединяю…</T>
      </Cover>
      <Pressable
        style={StyleSheet.absoluteFill}
        accessible={speaking}
        accessibilityRole="button"
        accessibilityLabel="Перебить"
        onPress={interrupt}
      />
      <KeyboardAvoidingView style={styles.layers} behavior="padding">
        <View style={[styles.top, { paddingTop: insets.top + space.m }]}>
          {connected && (
            <>
              <View style={styles.title}>
                <T kind="heading" numberOfLines={1} style={[styles.light, styles.shrink]}>{name}</T>
                <Duration />
              </View>
              <View style={styles.status}>
                {(hearing || speaking) && <Wave active color={colors.onBrand} height={18} bars={9} />}
                <T kind="label" style={styles.light} accessibilityLiveRegion="polite">{status}</T>
              </View>
              <T kind="caption" style={styles.light}>Видео и голос созданы ИИ</T>
            </>
          )}
        </View>

        <View style={[styles.bottom, { paddingBottom: keyboard ? space.m : insets.bottom + space.l }]}>
          {line && (captions || line.error) && (
            <Appear key={line.question} style={styles.captions}>
              <ScrollView style={{ maxHeight: height * (keyboard ? 0.16 : 0.2) }} contentContainerStyle={styles.lines}>
                {line.question && <T kind="muted" style={styles.faint}>{line.question}</T>}
                {line.answer && <T kind="story" style={styles.light}>{line.answer}</T>}
                {line.error && <T kind="label" style={styles.light} accessibilityLiveRegion="polite">{line.error}</T>}
              </ScrollView>
            </Appear>
          )}
          <View style={styles.composer}>
            <TextInput
              style={styles.input}
              value={text}
              onChangeText={(next) => {
                active.current = Date.now();
                setText(next);
              }}
              onFocus={() => setTyping(true)}
              onBlur={() => setTyping(false)}
              onSubmitEditing={send}
              maxLength={500}
              returnKeyType="send"
              selectionColor={colors.onBrand}
              cursorColor={colors.onBrand}
              keyboardAppearance="dark"
              accessibilityLabel="Ваш вопрос"
              placeholder="Написать вопрос"
              placeholderTextColor={colors.onBrandSoft}
            />
            {!!text.trim() && <IconButton icon="arrow-up" label="Спросить" disabled={!canSend} onPress={send} />}
          </View>
          {!keyboard && (
            <View style={styles.controls}>
              <Control icon={captions ? 'chatbox-ellipses' : 'chatbox-ellipses-outline'} title="Субтитры" on={captions} onPress={() => setCaptions(!captions)} />
              {canListen && <Control icon={mic ? 'mic' : 'mic-off'} title="Микрофон" on={mic} onPress={() => setMic(!mic)} />}
              <Control icon="call" title="Завершить" hangUp onPress={onClose} />
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Закрывает видео, пока оно не пошло, и плавно растворяется. */
function Cover({ hidden, children }: { hidden: boolean; children: ReactNode }) {
  const [shown] = useState(() => new Animated.Value(1));
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!hidden) return;
    const run = Animated.timing(shown, { toValue: 0, duration: 350, useNativeDriver: nativeDriver });
    run.start(({ finished }) => finished && setGone(true));
    return () => run.stop();
  }, [hidden, shown]);
  if (gone) return null;
  return <Animated.View style={[StyleSheet.absoluteFill, styles.fill, styles.center, { opacity: shown }]}>{children}</Animated.View>;
}

/** Отдельно, чтобы раз в секунду перерисовывались только цифры. */
function Duration() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const began = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return <T kind="muted" style={styles.time}>{clock(seconds)}</T>;
}

type ControlProps = { icon: IconName; title: string; on?: boolean; hangUp?: boolean; onPress: () => void };

function Control({ icon, title, on, hangUp, onPress }: ControlProps) {
  const press = () => {
    haptics.select();
    onPress();
  };
  return (
    <Press
      accessibilityLabel={title}
      accessibilityRole={hangUp ? 'button' : 'switch'}
      accessibilityState={hangUp ? undefined : { checked: on }}
      scaleTo={0.92}
      onPress={press}
      style={styles.control}>
      <View style={[styles.circle, on && styles.circleOn, hangUp && styles.circleEnd]}>
        <Ionicons name={icon} size={26} color={on ? colors.brand : colors.onBrand} style={hangUp && styles.hungUp} />
      </View>
      <T kind="caption" maxFontSizeMultiplier={1.3} style={styles.light}>{title}</T>
    </Press>
  );
}

const glass = 'rgba(33, 12, 27, 0.6)';

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.brand },
  center: { alignItems: 'center', justifyContent: 'center', gap: space.m, padding: space.xl },
  light: { color: colors.onBrand },
  faint: { color: colors.onBrandSoft },
  shrink: { flexShrink: 1 },
  reason: { color: colors.onBrandSoft, textAlign: 'center' },
  after: { alignSelf: 'stretch', maxWidth: 360, width: '100%', marginHorizontal: 'auto', gap: space.s, marginTop: space.l },
  layers: { flex: 1, justifyContent: 'space-between', pointerEvents: 'box-none' },
  // Затемнение по краям: белый текст читается на любом видео.
  top: {
    alignItems: 'center', gap: space.xs, paddingHorizontal: space.l, paddingBottom: space.xl, pointerEvents: 'none',
    backgroundImage: 'linear-gradient(to bottom, rgba(33, 12, 27, 0.75), rgba(33, 12, 27, 0))',
  },
  title: { flexDirection: 'row', alignItems: 'baseline', gap: space.s },
  time: { color: colors.onBrandSoft, fontVariant: ['tabular-nums'] },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 24 },
  bottom: {
    gap: space.l, paddingHorizontal: space.l, paddingTop: space.xl, width: '100%', pointerEvents: 'box-none',
    backgroundImage: 'linear-gradient(to top, rgba(33, 12, 27, 0.8), rgba(33, 12, 27, 0))',
  },
  captions: { width: '100%', maxWidth: 560, alignSelf: 'center', borderRadius: radius.m, overflow: 'hidden', backgroundColor: glass },
  lines: { padding: 16, gap: space.s },
  composer: {
    flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: 560, alignSelf: 'center', minHeight: 52,
    paddingLeft: space.l, paddingRight: space.xs, borderRadius: radius.full, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.3)', backgroundColor: glass,
  },
  input: { flex: 1, minWidth: 0, height: 50, color: colors.onBrand, fontFamily: fonts.regular, fontSize: 16 },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: space.xl },
  control: { alignItems: 'center', gap: space.s, minWidth: 76 },
  circle: { width: 64, height: 64, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255, 255, 255, 0.22)' },
  circleOn: { backgroundColor: colors.onBrand },
  circleEnd: { backgroundColor: colors.live },
  hungUp: { transform: [{ rotate: '135deg' }] },
});
