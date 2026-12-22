import Constants from 'expo-constants';

// Адрес подставляет app.config.js при запуске Expo.
export const serverUrl: string = Constants.expoConfig?.extra?.serverUrl ?? '';
