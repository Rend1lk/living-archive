import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { Skeleton } from '../../components/motion';
import { Portrait } from '../../components/Portrait';
import { Screen } from '../../components/Screen';
import { Sheet } from '../../components/Sheet';
import { Button, Card, Empty, Field, type IconName, PhotoField, Row, T } from '../../components/ui';
import { useArchive } from '../../lib/archive';
import { serverUrl } from '../../lib/connection';
import { confirmDelete, toast } from '../../lib/dialogs';
import { useArchiveState, useCloneVoice, useSavePerson, useWipe } from '../../lib/queries';
import { useSound } from '../../lib/sound';
import { colors, space } from '../../lib/theme';
import type { ArchiveState } from '../../lib/types';

const SERVICES: [keyof ArchiveState['services'], string, string, IconName][] = [
  ['llm', 'Ответы ИИ', 'Gemini', 'sparkles-outline'],
  ['stt', 'Распознавание речи', 'Groq', 'mic-outline'],
  ['voice', 'Клон голоса', 'Fish Audio', 'volume-medium-outline'],
  ['avatar', 'Видеоаватар', 'Anam', 'videocam-outline'],
];

export default function PersonScreen() {
  const { api } = useArchive();
  const { stop } = useSound();
  // Экран всегда про «Мой архив», даже если открыт пример.
  const { data: mine, error, refetch } = useArchiveState('mine');
  // null: поле не трогали, показываем сохранённое на сервере.
  const [nameDraft, setName] = useState<string | null>(null);
  const [yearsDraft, setYears] = useState<string | null>(null);
  const name = nameDraft ?? mine?.person.name ?? '';
  const years = yearsDraft ?? mine?.person.years ?? '';
  const [photo, setPhoto] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);

  const [sheet, setSheet] = useState<'person' | 'voice' | null>(null);
  const { mutateAsync: updatePerson } = useSavePerson();
  const { mutateAsync: createClone } = useCloneVoice();
  const { mutateAsync: wipeArchive } = useWipe();

  // Ключи сервисов меняют на компьютере, поэтому при каждом открытии экрана спрашиваем сервер заново.
  useFocusEffect(useCallback(() => {
    refetch({ cancelRefetch: false });
  }, [refetch]));

  const clearDraft = () => {
    setName(null);
    setYears(null);
    setPhoto(null);
  };

  const savePerson = async () => {
    await updatePerson({ name, years, photo });
    setSheet(null);
    toast('Сохранено');
  };
  const cloneVoice = async () => {
    await createClone();
    setSheet(null);
    toast('Клон голоса создан');
  };
  const wipe = async () => {
    if (!(await confirmDelete('Удалить весь «Мой архив»: рассказы, записи, фото и клон голоса? Восстановить будет нельзя.'))) return;
    stop();
    await wipeArchive();
    clearDraft();
    toast('Архив удалён');
  };

  const clips = mine?.stories.filter((s) => s.audio).length ?? 0;
  const services = mine?.services;
  const voiceStatus = mine?.hasVoice ? 'Клон создан. После новых записей его можно пересоздать.'
    : !services?.voice ? 'Чтобы создать клон, впишите FISH_API_KEY в файл server/.env и перезапустите сервер.'
    : clips ? `Записей голоса: ${clips}. Чем больше чистой речи, тем точнее клон.`
    : 'Сначала запишите голосом хотя бы один рассказ.';

  const person = mine?.person;

  if (!mine) {
    return (
      <Screen title="Владелец">
        {error
          ? <Empty icon="cloud-offline-outline" title="Архив не открылся" text={error.message} action={<Button title="Повторить" onPress={() => refetch()} />} />
          : [116, 180, 220].map((height) => <Skeleton key={height} style={{ height }} />)}
      </Screen>
    );
  }

  return (
    <Screen title="Владелец" subtitle="Чьи рассказы хранит «Мой архив»" onRefresh={refetch}>
      <Card style={styles.profile}>
        {person && <Portrait person={person} size={84} />}
        <View style={styles.grow}>
          <T kind="heading">{person?.name || 'Имя не указано'}</T>
          <T kind="muted">{person?.years || 'Добавьте строку о себе и портрет'}</T>
        </View>
        <Button kind="quiet" title={person?.name ? 'Изменить' : 'Заполнить'} onPress={() => setSheet('person')} style={styles.wide} />
      </Card>

      <View style={styles.group}>
        <T kind="heading">Голос</T>
        <Card style={styles.padded}>
          <T>{voiceStatus}</T>
          <Button title={mine.hasVoice ? 'Пересоздать клон' : 'Создать клон голоса'} onPress={() => setSheet('voice')} disabled={!services?.voice || !clips} />
        </Card>
      </View>

      <View style={styles.group}>
        <T kind="heading">Подключения</T>
        <Card>
          {SERVICES.map(([key, label, provider, icon], i) => (
            <Row
              key={key}
              first={!i}
              icon={icon}
              title={label}
              value={`${provider}, ${services?.[key] ? 'подключено' : 'нет ключа'}`}
              selected={services?.[key]}
              end={services?.[key] ? 'checkmark-circle' : 'remove-circle-outline'}
            />
          ))}
          <Row icon="server-outline" title="Сервер" value={serverUrl} />
        </Card>
        <T kind="caption">На бесплатных тарифах сервисы могут использовать отправленные данные, поэтому не добавляйте то, что страшно раскрыть.</T>
      </View>

      <View style={styles.group}>
        <T kind="heading">Удаление</T>
        <T kind="muted">Удаляет рассказы, записи, фотографии и клон голоса. Восстановить их нельзя.</T>
        <Button kind="danger" icon="trash-outline" title="Удалить мой архив" onPress={wipe} />
      </View>

      <Sheet open={sheet === 'person'} onClose={() => setSheet(null)} onClosed={clearDraft} title="Владелец архива">
        <PhotoField label="Портрет" uri={photo} current={person?.photo && api.media(person.photo)} onChange={setPhoto} />
        <Field label="Имя" value={name} onChangeText={setName} maxLength={80} autoComplete="name" />
        <Field label="О себе одной строкой" value={years} onChangeText={setYears} maxLength={80} placeholder="родилась в 1950 году, Алматы" />
        <Button title="Сохранить" onPress={savePerson} disabled={!name.trim()} />
      </Sheet>

      <Sheet open={sheet === 'voice'} onClose={() => setSheet(null)} onClosed={() => setConsent(false)} title="Клон голоса">
        <T>Архив будет отвечать голосом, похожим на настоящий. Записи отправятся в Fish Audio.</T>
        <Card style={styles.consent}>
          <T style={styles.grow}>Я владелец этого голоса или получил(а) его прямое согласие на создание клона.</T>
          <Switch
            value={consent}
            onValueChange={setConsent}
            accessibilityLabel="Согласие владельца голоса"
            trackColor={{ true: colors.brand, false: colors.sunken }}
            thumbColor={colors.surface}
            ios_backgroundColor={colors.sunken}
          />
        </Card>
        <Button title="Создать клон голоса" onPress={cloneVoice} disabled={!consent || !services?.voice || !clips} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, gap: 2 },
  profile: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16, padding: space.l },
  wide: { width: '100%' },
  group: { gap: space.m, marginTop: space.m },
  padded: { padding: space.l, gap: 16 },
  consent: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: space.l },
});
