import { NativeTabs } from 'expo-router/native-tabs';
import { Platform } from 'react-native';

import { colors } from '../../lib/theme';

const { Trigger } = NativeTabs;

/** Системная панель вкладок: Liquid Glass на iOS 26, Material на Android. */
export default function TabsLayout() {
  return (
    <NativeTabs
      tintColor={colors.ink}
      iconColor={{ default: colors.soft, selected: colors.ink }}
      labelStyle={{ default: { color: colors.soft }, selected: { color: colors.ink } }}
      // На iPhone фон панели рисует система, поэтому цвет задаём только Android.
      backgroundColor={Platform.OS === 'android' ? colors.ground : undefined}
      indicatorColor={colors.raised}
      blurEffect="systemChromeMaterialDark"
      minimizeBehavior="onScrollDown">
      {/* Внизу разговора поле ввода, отступ под панель экран задаёт сам. */}
      <Trigger name="index" disableAutomaticContentInsets>
        <Trigger.Icon sf={{ default: 'bubble.left', selected: 'bubble.left.fill' }} md="chat_bubble" />
        <Trigger.Label>Разговор</Trigger.Label>
      </Trigger>
      <Trigger name="stories">
        <Trigger.Icon sf={{ default: 'book', selected: 'book.fill' }} md="menu_book" />
        <Trigger.Label>Рассказы</Trigger.Label>
      </Trigger>
      <Trigger name="record">
        <Trigger.Icon sf={{ default: 'mic', selected: 'mic.fill' }} md="mic" />
        <Trigger.Label>Записать</Trigger.Label>
      </Trigger>
      <Trigger name="person">
        <Trigger.Icon sf={{ default: 'person', selected: 'person.fill' }} md="person" />
        <Trigger.Label>Владелец</Trigger.Label>
      </Trigger>
    </NativeTabs>
  );
}
