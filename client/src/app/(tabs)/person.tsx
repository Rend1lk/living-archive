import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { Screen } from '../../components/Screen';
import { Button, Field, PhotoField, T } from '../../components/ui';
import { useArchive } from '../../lib/archive';
import { serverUrl } from '../../lib/connection';
import { confirmDelete, notify, notifyError } from '../../lib/dialogs';
import { useSound } from '../../lib/sound';
import { colors } from '../../lib/theme';
import type { ArchiveState } from '../../lib/types';

export default function PersonScreen() {
  const { api, archive, reload } = useArchive();
  const { stop } = useSound();
  // Экран всегда про «Мой архив», даже если открыт пример.
  const [mine, setMine] = useState<ArchiveState | null>(null);
  // null: поле не трогали, показываем сохранённое на сервере.
  const [nameDraft, setName] = useState<string | null>(null);
  const [yearsDraft, setYears] = useState<string | null>(null);
  const name = nameDraft ?? mine?.person.name ?? '';
  const years = yearsDraft ?? mine?.person.years ?? '';
  const [photo, setPhoto] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);

  const load = useCallback(async () => setMine(await api.state('mine')), [api]);
  useFocusEffect(useCallback(() => {
    load().catch(notifyError);
  }, [load]));

  const refresh = () => Promise.all([load(), archive === 'mine' && reload()]);

  const clearDraft = () => {
    setName(null);
    setYears(null);
    setPhoto(null);
  };

  const savePerson = async () => {
    await api.savePerson(name, years, photo);
    await refresh();
    clearDraft();
    notify('Сохранено.');
  };
  const cloneVoice = async () => {
    await api.cloneVoice();
    setConsent(false);
    await refresh();
    notify('Клон голоса создан.');
  };
  const wipe = async () => {
    if (!(await confirmDelete('Удалить весь «Мой архив»: рассказы, записи, фото и клон голоса? Восстановить будет нельзя.'))) return;
    stop();
    await api.wipe();
    clearDraft();
    await refresh();
    notify('Архив удалён.');
  };

  const clips = mine?.stories.filter((s) => s.audio).length ?? 0;
  const services = mine?.services;
  const voiceStatus = mine?.hasVoice ? 'Клон создан. После новых записей его можно пересоздать.'
    : !services?.voice ? 'Чтобы создать клон, впишите FISH_API_KEY в файл server/.env и перезапустите сервер.'
    : clips ? `Записей голоса: ${clips}. Чем больше чистой речи, тем точнее клон.`
    : 'Сначала запишите голосом хотя бы один рассказ.';

  return (
    <Screen>
      <T kind="title">Владелец архива</T>
      <T kind="muted">Эти настройки относятся к «Моему архиву».</T>
      <Field label="Имя" value={name} onChangeText={setName} maxLength={80} />
      <Field label="О себе одной строкой" value={years} onChangeText={setYears} maxLength={80} placeholder="родилась в 1950 году, Алматы" />
      <PhotoField label="Портрет" uri={photo} current={mine?.person.photo && api.media(mine.person.photo)} onChange={setPhoto} />
      <Button title="Сохранить" onPress={savePerson} disabled={!name.trim()} />

      <T kind="heading" style={styles.section}>Голос</T>
      {mine && <T>{voiceStatus}</T>}
      <View style={styles.consent}>
        <Switch value={consent} onValueChange={setConsent} accessibilityLabel="Согласие владельца голоса" trackColor={{ true: colors.accent, false: colors.raised }} thumbColor={colors.ink} />
        <T style={styles.consentText}>Я владелец этого голоса или получил(а) его прямое согласие на создание клона. Записи будут отправлены в Fish Audio.</T>
      </View>
      <Button title="Создать клон голоса" onPress={cloneVoice} disabled={!consent || !services?.voice || !clips} />

      <T kind="heading" style={styles.section}>Подключённые сервисы</T>
      {services && ([
        ['Ответы ИИ, Gemini', services.llm], ['Распознавание речи, Groq', services.stt],
        ['Клон голоса, Fish Audio', services.voice], ['Видеоаватар, Anam', services.avatar],
      ] as const).map(([label, on]) => (
        <View key={label} style={styles.service}>
          <T>{label}</T>
          <T kind={on ? 'body' : 'muted'}>{on ? 'Подключено' : 'Нет ключа'}</T>
        </View>
      ))}
      <T kind="muted">На бесплатных тарифах сервисы могут использовать отправленные данные, поэтому не добавляйте то, что страшно раскрыть.</T>

      <T kind="heading" style={styles.section}>Сервер</T>
      <T>{serverUrl}</T>

      <T kind="heading" style={styles.section}>Удаление</T>
      <T>Удаляет рассказы, записи, фотографии и клон голоса. Восстановить их нельзя.</T>
      <Button kind="danger" title="Удалить мой архив" onPress={wipe} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 24 },
  consent: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  consentText: { flex: 1 },
  service: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
});
