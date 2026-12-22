import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts } from '../../lib/theme';

const icon = (name: ComponentProps<typeof Ionicons>['name']) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  };

/** В браузере системной панели нет. Веб-версия нужна только для разработки. */
export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.soft,
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 14 },
        tabBarStyle: { height: 60 + bottom, backgroundColor: colors.surface, borderTopColor: colors.line },
        tabBarHideOnKeyboard: true,
      }}>
      <Tabs.Screen name="index" options={{ title: 'Разговор', tabBarIcon: icon('chatbubble-outline') }} />
      <Tabs.Screen name="stories" options={{ title: 'Рассказы', tabBarIcon: icon('book-outline') }} />
      <Tabs.Screen name="record" options={{ title: 'Записать', tabBarIcon: icon('mic-outline') }} />
      <Tabs.Screen name="person" options={{ title: 'Владелец', tabBarIcon: icon('person-outline') }} />
    </Tabs>
  );
}
