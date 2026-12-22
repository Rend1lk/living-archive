import { Alert, Platform } from 'react-native';

// В react-native-web Alert ничего не показывает, поэтому там берём диалоги браузера.
export function notify(message: string) {
  if (Platform.OS === 'web') window.alert(message);
  else Alert.alert('Живой архив', message);
}

type Listener = (message: string) => void;
let listener: Listener | null = null;

/** Короткое «готово» поверх экрана. Для ошибок есть notify: их нельзя пропустить. */
export const toast = (message: string) => listener?.(message);

export function onToast(next: Listener) {
  listener = next;
  return () => {
    if (listener === next) listener = null;
  };
}

export const notifyError = (e: unknown) => notify(e instanceof Error ? e.message : 'Что-то пошло не так.');

export function confirmDelete(message: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(message));
  return new Promise((resolve) =>
    Alert.alert('Удаление', message, [
      { text: 'Отмена', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Удалить', style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }),
  );
}
