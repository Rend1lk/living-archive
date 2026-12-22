import { DefaultTheme } from 'expo-router';
import type { TextStyle, ViewStyle } from 'react-native';

export const colors = {
  ground: '#eff2f0', // фон экранов и шторок
  surface: '#ffffff', // карточки, поля
  sunken: '#e1e7e4', // тихие кнопки, заглушки загрузки
  line: '#d9e0dc',
  handle: '#b3c0ba', // ручка шторки
  ink: '#13201c',
  soft: '#586761',
  hint: '#6b7973', // подсказка в пустом поле
  brand: '#143d36', // сцена человека и главное действие; тот же цвет у страницы видеоаватара
  brandRaised: '#24534a', // кнопки поверх brand
  brandSoft: '#dbe8e3',
  onBrand: '#ffffff',
  onBrandSoft: '#b4cbc4',
  live: '#cc3526', // запись живого голоса и «Завершить» в звонке
  liveSoft: '#fae3df',
  mark: '#f7e6a6', // цитата, на которой построен ответ
  danger: '#a92318',
  scrim: '#0b1f1b',
};

// Literata только для слов самого человека: видно, где говорит он, а где программа.
export const fonts = {
  regular: 'GolosText_400Regular',
  medium: 'GolosText_500Medium',
  bold: 'GolosText_600SemiBold',
  story: 'Literata_400Regular',
  storyTitle: 'Literata_500Medium',
};

export const type = {
  display: { fontFamily: fonts.bold, fontSize: 32, lineHeight: 38, letterSpacing: -0.6, color: colors.ink },
  title: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 33, letterSpacing: -0.4, color: colors.ink },
  heading: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 25, letterSpacing: -0.2, color: colors.ink },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, color: colors.ink },
  label: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22, color: colors.ink },
  muted: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.soft },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.soft },
  warning: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.danger },
  story: { fontFamily: fonts.story, fontSize: 18, lineHeight: 29, color: colors.ink },
  storyTitle: { fontFamily: fonts.storyTitle, fontSize: 19, lineHeight: 26, color: colors.ink },
} satisfies Record<string, TextStyle>;

/** Шаг 4. Внутри группы s–m, между группами xl, поле экрана l. */
export const space = { xs: 4, s: 8, m: 12, l: 20, xl: 32 };
export const radius = { s: 12, m: 18, l: 28, full: 999 };

export const shadow = {
  card: { boxShadow: '0 1px 2px rgba(19, 32, 28, 0.05)' },
  float: { boxShadow: '0 6px 24px rgba(19, 32, 28, 0.12)' },
} satisfies Record<string, ViewStyle>;

// Фон навигации совпадает с фоном экранов, иначе при смене вкладок мелькает чужой цвет.
export const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.brand, background: colors.ground, card: colors.surface, text: colors.ink, border: colors.line,
  },
};
