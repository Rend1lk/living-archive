import { DarkTheme } from 'expo-router';

export const colors = {
  ground: '#0f1110', // фон
  card: '#1a1d1b', // поля, карточки, реплики
  raised: '#2a2e2b', // выбранное поверх card
  line: '#292d2a',
  ink: '#f2f0ea',
  soft: '#9ba19c',
  accent: '#ff9270', // только живой голос: волна, запись, микрофон
  mark: '#54301f',
  danger: '#ff8f85',
};

// Literata только для слов самого человека: видно, где говорит он, а где программа.
export const fonts = {
  regular: 'GolosText_400Regular',
  bold: 'GolosText_600SemiBold',
  story: 'Literata_400Regular',
};

// Без тёмной темы навигации iOS мигает белым при переключении вкладок.
export const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.ink, background: colors.ground, card: colors.ground, text: colors.ink, border: colors.line,
  },
};
