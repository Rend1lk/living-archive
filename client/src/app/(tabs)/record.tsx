import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen } from '../../components/Screen';
import { Button, Field, PhotoField, T } from '../../components/ui';
import { useArchive } from '../../lib/archive';
import { notify } from '../../lib/dialogs';
import { fonts } from '../../lib/theme';
import { useRecording } from '../../lib/useRecording';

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
const EMPTY = { text: '', title: '', year: '', place: '' };

export default function RecordScreen() {
  const { api, state, archive, choose, reload } = useArchive();
  const [index, setIndex] = useState(0);
  const [followup, setFollowup] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [photo, setPhoto] = useState<string | null>(null);
  const [audio, setAudio] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const draft = useRef(0); // номер рассказа: запоздавший ответ не должен попасть в следующий

  const [topic, planned] = QUESTIONS[index % QUESTIONS.length];
  const question = followup ?? planned;
  const set = (key: keyof typeof EMPTY) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const mic = useRecording(480, async (uri) => {
    const id = draft.current;
    setAudio(uri);
    if (!state?.services.stt) return setStatus('Запись готова. Напишите ниже, о чём она.');
    setStatus('Перевожу в текст…');
    try {
      const text = await api.transcribe(uri);
      if (id !== draft.current) return;
      setForm((f) => ({ ...f, text: [f.text, text].filter(Boolean).join('\n') }));
      setStatus('Проверьте текст, особенно имена и даты.');
    } catch (e) {
      if (id === draft.current) setStatus(`${e instanceof Error ? e.message : ''} Напишите текст вручную.`.trim());
    }
  });

  const next = () => {
    if (!followup) setIndex(index + 1);
    setFollowup(null);
  };

  const save = async () => {
    await api.addStory({ ...form, question }, photo, audio);
    const id = ++draft.current;
    setForm(EMPTY);
    setPhoto(null);
    setAudio(null);
    setStatus('');
    next();
    if (archive === 'mine') await reload();
    else choose('mine');
    notify('Рассказ сохранён в «Мой архив».');
    // Уточнение приятно, но не обязательно: ошибку не показываем.
    api.followup(question, form.text).then((q) => q && id === draft.current && setFollowup(q)).catch(() => {});
  };

  const time = `${Math.floor(mic.seconds / 60)}:${String(mic.seconds % 60).padStart(2, '0')}`;
  return (
    <Screen>
      <View>
        <T kind="muted">{followup ? 'Уточнение к прошлому рассказу' : topic}</T>
        <T kind="title">{question}</T>
      </View>
      <View style={styles.row}>
        <Button kind={mic.recording ? 'live' : 'primary'} title={mic.recording ? `Остановить, ${time}` : audio ? 'Записать заново' : 'Записать голос'} onPress={mic.recording ? mic.stop : mic.start} />
        <Button kind="quiet" title="Другой вопрос" onPress={next} disabled={mic.recording} />
      </View>
      {!!status && <T kind="muted" accessibilityLiveRegion="polite">{status}</T>}
      <Field label="Рассказ" value={form.text} onChangeText={set('text')} multiline maxLength={20000} style={styles.text} placeholder="Запишите голос или напишите текстом" />
      <Field label="Название" value={form.title} onChangeText={set('title')} maxLength={120} placeholder="Например: Как мы переехали" />
      <Field label="Год" value={form.year} onChangeText={set('year')} maxLength={20} />
      <Field label="Место" value={form.place} onChangeText={set('place')} maxLength={120} />
      <PhotoField label="Фотография" uri={photo} onChange={setPhoto} />
      <Button title="Сохранить в мой архив" onPress={save} disabled={mic.recording || !form.text.trim()} />
      <Button kind="quiet" title="К моим рассказам" onPress={() => {
        choose('mine');
        router.navigate('/stories');
      }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  text: { minHeight: 170, textAlignVertical: 'top', fontFamily: fonts.story, fontSize: 17 },
});
