import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Адрес подставляет app.config.js при запуске Expo. В веб-сборку Expo поле extra не передаёт,
// поэтому там сервер ищем на том же компьютере.
const webUrl = () => process.env.EXPO_PUBLIC_SERVER_URL ?? `http://${window.location.hostname}:8000`;

export const serverUrl: string = Platform.OS === 'web' ? webUrl() : Constants.expoConfig?.extra?.serverUrl ?? '';
