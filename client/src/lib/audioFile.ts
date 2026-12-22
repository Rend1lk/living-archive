import * as DocumentPicker from 'expo-document-picker';

const MAX_SIZE = 25 * 1024 * 1024; // больше не примет сервер

/** Готовая запись с телефона, например голосовое из мессенджера. null, если передумали. */
export async function pickAudio(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ['audio/*', 'application/ogg'], base64: false });
  if (result.canceled) return null;
  const { uri, size } = result.assets[0];
  if (size && size > MAX_SIZE) throw new Error('Файл больше 25 МБ. Разделите запись на части.');
  return uri;
}
