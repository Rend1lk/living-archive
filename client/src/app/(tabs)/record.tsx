import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ArchiveSwitch } from '../../components/ArchiveSwitch';
import { Appear, Press } from '../../components/motion';
import { Screen } from '../../components/Screen';
import { Sheet } from '../../components/Sheet';
import { Button, Card, Field, IconButton, type IconName, PhotoField, Row, T } from '../../components/ui';
import { Wave } from '../../components/Wave';
import { nameOf, useArchive } from '../../lib/archive';
import { pickAudio } from '../../lib/audioFile';
import { confirmDelete, notifyError, toast } from '../../lib/dialogs';
import { haptics } from '../../lib/haptics';
import { useAddStory, useFollowup, useTranscribe } from '../../lib/queries';
import { colors, fonts, radius, space } from '../../lib/theme';
import { clock, useRecording } from '../../lib/useRecording';

const QUESTIONS = [
  ['Детство', 'Каким вы помните дом, в котором выросли?'],
  ['Семья', 'Чему вас научили родители?'],
  ['Любовь', 'Как вы встретили близкого человека?'],
  ['Традиции', 'Какой праздник в вашей семье был главным и как его отмечали?'],
  ['Кухня', 'Какое блюдо вы готовите так, как готовили до вас? Расскажите рецепт.'],
  ['Работа', 'Каким был ваш первый рабочий день?'],
  ['Перемены', 'Какое событие разделило вашу жизнь на до и после?'],
  ['Предки', 'Какую историю о бабушках и дедушках нельзя забыть?'],
  ['Ошибки', 'О чём вы жалеете?'],
  ['Радость', 'Какой день вы прожили бы ещё раз?'],
  ['Слова', 'Какую поговорку или песню вы хотите передать дальше?'],
  ['Будущее', 'Что вы скажете правнукам, которых ещё не встретили?'],
];
const MAX_TEXT = 20000;
const EMPTY = { text: '', title: '', year: '', place: '' };

export default function RecordScreen() {
  const { state, choose, own, people } = useArchive();
  const { mutateAsync: transcribe } = useTranscribe();
  const { mutateAsync: addStory } = useAddStory();
  const { mutateAsync: askFollowup } = useFollowup();
  const [index, setIndex] = useState(0);
  const [followup, setFollowup] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [photo, setPhoto] = useState<string | null>(null);
  const [audio, setAudio] = useState<string | null>(null);
  const [fromFile, setFromFile] = useState(false); // начали с готовой записи: она не ответ на вопрос с экрана
  const [status, setStatus] = useState('');
  const [writing, setWriting] = useState(false);
  const [details, setDetails] = useState(false); // поля открывает кнопка «Описать подробнее»
  const [topicsOpen, setTopicsOpen] = useState(false);
  const draft = useRef(0); // номер рассказа: запоздавший ответ не должен попасть в следующий

  const [topic, planned] = QUESTIONS[index % QUESTIONS.length];
  const question = followup ?? planned;
  const owner = nameOf(people.find((p) => p.id === own));
  const asked = fromFile ? '' : question;
  const set = (key: keyof typeof EMPTY) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const addAudio = async (uri: string) => {
    const id = draft.current;
    setAudio(uri);
    // Без текста рассказ не сохранить, поэтому, если его нет, поля открываем сами.
    if (!state?.services.stt) {
      setDetails(true);
      return setStatus('Запись готова. Напишите ниже, о чём она.');
    }
    setStatus('Перевожу в текст…');
    try {
      const text = await transcribe(uri);
      if (id !== draft.current) return;
      if (!text) {
        setDetails(true);
        return setStatus('Не удалось разобрать речь. Напишите ниже, о чём запись.');
      }
      const full = [form.text, text].filter(Boolean).join('\n');
      setForm((f) => ({ ...f, text: [f.text, text].filter(Boolean).join('\n').slice(0, MAX_TEXT) }));
      setStatus(full.length > MAX_TEXT ? 'Текст длинный, поместилось только начало. Запись сохранится целиком.' : 'Текст готов. Имена и даты лучше проверить.');
    } catch (e) {
      if (id !== draft.current) return;
      setDetails(true);
      setStatus(`${e instanceof Error ? e.message : ''} Напишите текст вручную.`.trim());
    }
  };
  const mic = useRecording(480, addAudio);

  const clear = () => {
    draft.current++;
    setForm(EMPTY);
    setPhoto(null);
    setAudio(null);
    setFromFile(false);
    setStatus('');
    setWriting(false);
    setDetails(false);
  };

  const next = () => {
    if (!followup) setIndex(index + 1);
    setFollowup(null);
  };

  const save = async () => {
    await addStory({ archive: own, fields: { ...form, question: asked }, photo, audio });
    clear();
    const id = draft.current;
    if (asked) next();
    choose(own);
    toast(`Рассказ сохранён: ${owner}`);
    // Уточнение приятно, но не обязательно: ошибку не показываем.
    askFollowup({ question: asked, answer: form.text }).then((q) => q && id === draft.current && setFollowup(q)).catch(() => {});
  };

  const discard = async () => {
    const empty = !audio && !photo && !Object.values(form).some((v) => v.trim());
    if (empty || (await confirmDelete('Удалить этот черновик? Запись и текст не сохранятся.'))) clear();
  };

  const toggleMic = () => {
    haptics.record();
    if (mic.recording) mic.stop();
    else mic.start();
  };

  // Сначала только вопрос и запись. Поля появляются, когда уже есть что заполнять.
  const editing = writing || !!audio || !!form.text;

  const upload = async () => {
    try {
      const uri = await pickAudio();
      if (!uri) return;
      if (!editing) setFromFile(true);
      await addAudio(uri);
    } catch (e) {
      notifyError(e);
    }
  };
  const heading = followup ? 'Уточнение к прошлому рассказу' : topic;

  return (
    <Screen
      title={editing ? 'Новый рассказ' : 'Записать'}
      action={editing && !mic.recording ? <IconButton icon="close" label="Удалить черновик" onPress={discard} /> : !editing && !mic.recording ? <ArchiveSwitch ownOnly /> : undefined}>
      {!fromFile && <View style={[styles.stage, editing && styles.stageSmall]}>
        <View style={styles.topic}>
          <T kind="label" style={styles.onBrandSoft}>{heading}</T>
          {!editing && !followup && <T kind="caption" style={styles.onBrandSoft}>{index % QUESTIONS.length + 1} из {QUESTIONS.length}</T>}
        </View>
        <Appear key={question}>
          <T kind={editing ? 'heading' : 'title'} style={styles.onBrand}>{question}</T>
        </Appear>
        {!editing && (
          <View style={styles.recorder}>
            <Wave active={mic.recording} color={mic.recording ? colors.onBrand : colors.onBrandSoft} height={56} bars={23} />
            <View style={styles.choices}>
              <Choice
                live
                icon={mic.recording ? 'stop' : 'mic'}
                label={mic.recording ? 'Остановить запись' : 'Записать голос'}
                title={mic.recording ? clock(mic.seconds) : 'Записать голос'}
                onPress={toggleMic}
              />
              {!mic.recording && <Choice icon="folder-open" label="Загрузить аудиофайл" title="Выбрать файл" onPress={upload} />}
            </View>
          </View>
        )}
      </View>}

      {!editing && (
        <>
          <View style={styles.pair}>
            <Button kind="quiet" title="Другой вопрос" onPress={next} disabled={mic.recording} style={styles.half} />
            <Button kind="quiet" title="Все темы" onPress={() => setTopicsOpen(true)} disabled={mic.recording} style={styles.half} />
          </View>
          {!mic.recording && (
            <Card>
              <Row first icon="create-outline" title="Написать текстом" end="chevron-forward" onPress={() => setWriting(true)} />
              <Row icon="book-outline" title="К рассказам" end="chevron-forward" onPress={() => {
                choose(own);
                router.navigate('/stories');
              }} />
            </Card>
          )}
        </>
      )}

      {editing && (
        <Appear style={styles.form}>
          <Card style={[styles.voice, mic.recording && styles.voiceLive]}>
            <IconButton
              kind="live"
              icon={mic.recording ? 'stop' : 'mic'}
              label={mic.recording ? 'Остановить запись' : audio ? 'Записать заново' : 'Записать голос'}
              onPress={toggleMic}
            />
            <View style={styles.grow}>
              <T kind="label">{mic.recording ? 'Идёт запись' : audio ? 'Голос добавлен' : 'Можно и голосом'}</T>
              <T kind="caption" accessibilityLiveRegion="polite" style={mic.recording && styles.time}>
                {mic.recording ? clock(mic.seconds) : status || (audio ? 'Нажмите, чтобы записать заново' : 'Нажмите, чтобы записать')}
              </T>
            </View>
            {mic.recording
              ? <Wave active color={colors.live} height={28} bars={9} />
              : <IconButton icon="folder-open-outline" label={audio ? 'Загрузить другой аудиофайл' : 'Загрузить аудиофайл'} onPress={upload} />}
          </Card>
          {(writing || details) && (
            <Field label="Рассказ" value={form.text} onChangeText={set('text')} multiline maxLength={MAX_TEXT} style={styles.text} placeholder="Расскажите своими словами" />
          )}
          {details ? (
            <Appear style={styles.form}>
              <Field label="Название" value={form.title} onChangeText={set('title')} maxLength={120} placeholder="Например: Как мы переехали" />
              <View style={styles.pair}>
                <View style={styles.year}><Field label="Год" value={form.year} onChangeText={set('year')} maxLength={20} placeholder="1974" /></View>
                <View style={styles.grow}><Field label="Место" value={form.place} onChangeText={set('place')} maxLength={120} placeholder="Город или село" /></View>
              </View>
              <PhotoField label="Фотография" uri={photo} onChange={setPhoto} />
            </Appear>
          ) : (
            <Button kind="quiet" icon="chevron-down" title="Описать подробнее" onPress={() => setDetails(true)} disabled={mic.recording} />
          )}
          <Button title={`Сохранить: ${owner}`} onPress={save} disabled={mic.recording || !form.text.trim()} />
        </Appear>
      )}

      <Sheet open={topicsOpen} onClose={() => setTopicsOpen(false)} title="О чём рассказать">
        <Card>
          {QUESTIONS.map(([name, text], i) => {
            const selected = !followup && i === index % QUESTIONS.length;
            return (
              <Row key={name} first={!i} title={name} value={text} selected={selected} end={selected ? 'checkmark' : undefined} onPress={() => {
                haptics.select();
                setFollowup(null);
                setIndex(i);
                setTopicsOpen(false);
              }} />
            );
          })}
        </Card>
      </Sheet>
    </Screen>
  );
}

type ChoiceProps = { icon: IconName; label: string; title: string; live?: boolean; onPress: () => void };

/** Крупная кнопка на карточке вопроса: записать сейчас или взять готовый файл. */
function Choice({ icon, label, title, live, onPress }: ChoiceProps) {
  return (
    <Press accessibilityLabel={label} scaleTo={0.92} onPress={onPress} style={styles.choice}>
      <View style={[styles.circle, live && styles.circleLive]}>
        <Ionicons name={icon} size={34} color={colors.onBrand} />
      </View>
      <T kind="label" style={[styles.onBrand, styles.time, styles.centered]}>{title}</T>
    </Press>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  onBrand: { color: colors.onBrand },
  onBrandSoft: { color: colors.onBrandSoft },
  stage: { padding: 24, gap: space.m, borderRadius: radius.l, borderCurve: 'continuous', backgroundColor: colors.brand },
  stageSmall: { padding: space.l, gap: space.xs, borderRadius: radius.m },
  topic: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  recorder: { alignItems: 'center', gap: 16, paddingTop: space.s },
  choices: { flexDirection: 'row', justifyContent: 'center', gap: space.l, alignSelf: 'stretch' },
  choice: { flex: 1, maxWidth: 150, alignItems: 'center', gap: space.m },
  circle: { width: 88, height: 88, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandRaised },
  circleLive: { backgroundColor: colors.live },
  centered: { textAlign: 'center' },
  time: { fontVariant: ['tabular-nums'] },
  pair: { flexDirection: 'row', gap: space.m },
  half: { flex: 1, paddingHorizontal: space.m },
  year: { width: 112 },
  form: { gap: space.l },
  voice: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, paddingRight: space.l },
  voiceLive: { backgroundColor: colors.liveSoft },
  text: { minHeight: 180, textAlignVertical: 'top', fontFamily: fonts.story, fontSize: 18, lineHeight: 28 },
});
