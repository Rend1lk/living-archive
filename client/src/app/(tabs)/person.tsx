import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';

import { Press, Skeleton } from '../../components/motion';
import { PersonSheet } from '../../components/PersonSheet';
import { Portrait } from '../../components/Portrait';
import { Screen } from '../../components/Screen';
import { Sheet } from '../../components/Sheet';
import { storyMeta } from '../../components/StorySheet';
import { Button, Card, Empty, type IconName, Row, T } from '../../components/ui';
import { nameOf, useArchive } from '../../lib/archive';
import { serverUrl } from '../../lib/connection';
import { confirmDelete, toast } from '../../lib/dialogs';
import { haptics } from '../../lib/haptics';
import { useArchiveState, useCloneVoice, useCreateAvatar, useWipe } from '../../lib/queries';
import { useSound } from '../../lib/sound';
import { colors, fonts, radius, space } from '../../lib/theme';
import type { ArchiveState } from '../../lib/types';

const SERVICES: [keyof ArchiveState['services'], string, string, IconName][] = [
  ['llm', 'Ответы ИИ', 'Qwen, Alem Plus', 'sparkles-outline'],
  ['stt', 'Распознавание речи', 'Groq', 'mic-outline'],
  ['voice', 'Клон голоса', 'Fish Audio', 'volume-medium-outline'],
  ['avatar', 'Видеоаватар', 'Anam', 'videocam-outline'],
];

const MAX_CLIPS = 10; // столько записей берёт сервер

/** Всё на экране относится к выбранному человеку, поэтому при смене он пересоздаётся. */
export default function PersonScreen() {
  const { own } = useArchive();
  return <PersonSettings key={own} />;
}

function PersonSettings() {
  const { archive, own, people, choose } = useArchive();
  const { stop } = useSound();
  const { data: mine, error, refetch } = useArchiveState(own);
  const [consent, setConsent] = useState(false);
  const [picked, setPicked] = useState<string[] | null>(null); // null: выбор не меняли
  const [sheet, setSheet] = useState<'person' | 'new' | 'voice' | 'avatar' | null>(null);
  const { mutateAsync: createClone } = useCloneVoice();
  const { mutateAsync: createAvatar } = useCreateAvatar();
  const { mutateAsync: wipeArchive } = useWipe();

  // Ключи сервисов меняют на компьютере, поэтому при каждом открытии экрана спрашиваем сервер заново.
  useFocusEffect(useCallback(() => {
    refetch({ cancelRefetch: false });
  }, [refetch]));

  const name = nameOf(mine?.person);
  const recordings = mine?.stories.filter((s) => s.audio) ?? [];
  const clips = recordings.length;
  const chosen = picked ?? recordings.slice(-MAX_CLIPS).map((s) => s.id);
  const toggle = (id: string) => {
    haptics.select();
    setPicked(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  };

  const cloneVoice = async () => {
    await createClone({ archive: own, stories: chosen });
    setSheet(null);
    toast('Клон голоса создан');
  };
  const makeAvatar = async () => {
    await createAvatar(own);
    setSheet(null);
    toast(mine?.hasVoice ? 'Видеоаватар создан' : 'Готово. Осталось создать клон голоса');
  };
  const wipe = async () => {
    if (!(await confirmDelete(`Удалить из архива: ${name}? Пропадут рассказы, записи, фото, клон голоса и видеоаватар. Восстановить будет нельзя.`))) return;
    stop();
    await wipeArchive(own);
    if (archive === own) choose(people.find((p) => p.id !== own)?.id ?? 'demo');
    toast('Удалено');
  };

  const services = mine?.services;
  const voiceStatus = mine?.hasVoice ? 'Клон создан. После новых записей его можно пересоздать.'
    : !services?.voice ? 'Чтобы создать клон, впишите FISH_API_KEY в файл server/.env и перезапустите сервер.'
    : clips ? `Записей голоса: ${clips}. Чем больше чистой речи, тем точнее клон.`
    : 'Запишите голосом хотя бы один рассказ или загрузите готовую запись.';

  const person = mine?.person;
  const avatarStatus = !services?.avatar ? 'Чтобы портрет заговорил, впишите ANAM_API_KEY и FISH_API_KEY в файл server/.env и перезапустите сервер.'
    : !person?.photo ? 'Добавьте портрет: из него получится видео, где человек сам рассказывает и двигает губами и бровями.'
    : !mine?.hasAvatar ? 'Портрет оживёт: в «Разговоре» человек будет сам отвечать с живой мимикой.'
    : mine.hasVoice ? 'Создан. Откройте «Разговор» и нажмите на камеру. Если смените портрет, создайте его заново.'
    : 'Лицо готово. Чтобы оно заговорило, создайте клон голоса.';

  if (!mine) {
    return (
      <Screen title="Люди">
        {error
          ? <Empty icon="cloud-offline-outline" title="Архив не открылся" text={error.message} action={<Button title="Повторить" onPress={() => refetch()} />} />
          : [116, 180, 220].map((height) => <Skeleton key={height} style={{ height }} />)}
      </Screen>
    );
  }

  return (
    <Screen title="Люди" subtitle="У каждого свои рассказы, голос и аватар" onRefresh={refetch}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.stripContent}>
        {people.map((p) => {
          const on = p.id === own;
          return (
            <Press
              key={p.id}
              accessibilityLabel={nameOf(p)}
              accessibilityState={{ selected: on }}
              onPress={() => {
                haptics.select();
                stop();
                choose(p.id);
              }}
              style={styles.someone}>
              <View style={[styles.ring, on && styles.ringOn]}><Portrait person={p} size={64} /></View>
              <T kind="caption" numberOfLines={1} style={[styles.centered, on && styles.nameOn]}>{nameOf(p)}</T>
            </Press>
          );
        })}
        <Press accessibilityLabel="Добавить человека" onPress={() => setSheet('new')} style={styles.someone}>
          <View style={styles.ring}><View style={styles.add}><Ionicons name="add" size={28} color={colors.brand} /></View></View>
          <T kind="caption" style={styles.centered}>Добавить</T>
        </Press>
      </ScrollView>

      <Card style={styles.profile}>
        {person && <Portrait person={person} size={84} />}
        <View style={styles.grow}>
          <T kind="heading">{person?.name || 'Имя не указано'}</T>
          <T kind="muted">{person?.years || (person?.photo ? 'Добавьте пару слов о человеке' : 'Добавьте портрет и пару слов')}</T>
        </View>
        <Button kind="quiet" title={person?.name ? 'Изменить' : 'Заполнить'} onPress={() => setSheet('person')} style={styles.wide} />
      </Card>

      <View style={styles.group}>
        <T kind="heading">Голос</T>
        <Card style={styles.padded}>
          <T>{voiceStatus}</T>
          {!!clips && <Button title={mine.hasVoice ? 'Пересоздать клон' : 'Создать клон голоса'} onPress={() => setSheet('voice')} disabled={!services?.voice} />}
          <Button kind={clips ? 'quiet' : 'primary'} title={clips ? 'Добавить ещё запись' : 'Записать или загрузить'} onPress={() => router.navigate('/record')} />
        </Card>
      </View>

      <View style={styles.group}>
        <T kind="heading">Видеоаватар</T>
        <Card style={styles.padded}>
          <T>{avatarStatus}</T>
          {services?.avatar && !person?.photo
            ? <Button title="Добавить портрет" onPress={() => setSheet('person')} />
            : <Button title={mine.hasAvatar ? 'Создать заново' : 'Оживить портрет'} onPress={() => setSheet('avatar')} disabled={!services?.avatar} />}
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
        <T kind="muted">Удаляет рассказы, записи, фотографии, клон голоса и видеоаватар. Восстановить их нельзя.</T>
        <Button kind="danger" icon="trash-outline" title={`Удалить: ${name}`} onPress={wipe} />
      </View>

      <PersonSheet open={sheet === 'person'} onClose={() => setSheet(null)} edit={person && { archive: own, person }} />
      <PersonSheet open={sheet === 'new'} onClose={() => setSheet(null)} />

      <Sheet open={sheet === 'voice'} onClose={() => setSheet(null)} onClosed={() => {
        setConsent(false);
        setPicked(null);
      }} title={`Голос: ${name}`}>
        <T>Клон получит этот человек и его аватар. Отметьте до {MAX_CLIPS} записей, где звучит только его голос. Они отправятся в Fish Audio.</T>
        <Card>
          {recordings.map((s, i) => {
            const on = chosen.includes(s.id);
            return <Row key={s.id} first={!i} title={s.title} value={storyMeta(s)} selected={on} end={on ? 'checkmark-circle' : 'ellipse-outline'} onPress={() => toggle(s.id)} />;
          })}
        </Card>
        <Card style={styles.consent}>
          <T style={styles.grow}>Я владелец этого голоса или получил(а) его прямое согласие на создание клона.</T>
          <Consent value={consent} onChange={setConsent} label="Согласие владельца голоса" />
        </Card>
        <Button title="Создать клон голоса" onPress={cloneVoice} disabled={!consent || !services?.voice || !chosen.length || chosen.length > MAX_CLIPS} />
      </Sheet>

      <Sheet open={sheet === 'avatar'} onClose={() => setSheet(null)} onClosed={() => setConsent(false)} title={`Аватар: ${name}`}>
        {person && <View style={styles.center}><Portrait person={person} size={132} /></View>}
        <T>Лучше всего подходит чёткое фото одного взрослого человека: смотрит в камеру, рот закрыт, видны плечи, рук в кадре нет. Портрет отправится в Anam.</T>
        <Card style={styles.consent}>
          <T style={styles.grow}>На фото я или взрослый человек, который прямо согласился на создание видеоаватара.</T>
          <Consent value={consent} onChange={setConsent} label="Согласие человека на фото" />
        </Card>
        <Button title="Создать видеоаватар" onPress={makeAvatar} disabled={!consent} />
        <T kind="caption" style={styles.centered}>Может занять пару минут. Не закрывайте приложение.</T>
      </Sheet>
    </Screen>
  );
}

function Consent({ value, onChange, label }: { value: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      accessibilityLabel={label}
      trackColor={{ true: colors.brand, false: colors.sunken }}
      thumbColor={colors.surface}
      ios_backgroundColor={colors.sunken}
    />
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, gap: 2 },
  strip: { marginHorizontal: -space.l, flexGrow: 0 },
  stripContent: { paddingHorizontal: space.l, gap: space.s },
  someone: { width: 84, alignItems: 'center', gap: space.xs },
  ring: { padding: 3, borderRadius: radius.full, borderWidth: 2, borderColor: 'transparent' },
  ringOn: { borderColor: colors.brand },
  nameOn: { color: colors.brand, fontFamily: fonts.bold },
  add: { width: 64, height: 64, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandSoft },
  profile: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16, padding: space.l },
  center: { alignItems: 'center' },
  centered: { textAlign: 'center' },
  wide: { width: '100%' },
  group: { gap: space.m, marginTop: space.m },
  padded: { padding: space.l, gap: 16 },
  consent: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: space.l },
});
