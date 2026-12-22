import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import type { Answer, ArchiveName, ArchiveState, Someone, Story, Turn } from './types';

/** Файл с телефона для FormData. На вебе вместо File из expo-file-system нужен Blob. */
async function filePart(uri: string): Promise<Blob> {
  if (Platform.OS === 'web') return (await fetch(uri)).blob();
  return new File(uri) as unknown as Blob;
}

async function form(fields: Record<string, string>, files: Record<string, string | null> = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  for (const [key, uri] of Object.entries(files)) if (uri) data.append(key, await filePart(uri));
  return data;
}

export function createApi(url: string) {
  async function request<T>(method: string, path: string, body?: object, timeout = 150_000): Promise<T> {
    const isForm = body instanceof FormData;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeout);
    try {
      let res: Response;
      try {
        res = await fetch(url + path, {
          method,
          headers: body && !isForm ? { 'content-type': 'application/json' } : undefined,
          body: isForm ? body : body && JSON.stringify(body),
          signal: abort.signal,
        });
      } catch {
        throw new Error(`Сервер не отвечает: ${url}. Проверьте интернет на телефоне и что сервер запущен.`);
      }
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        const detail = json?.detail;
        throw new Error(typeof detail === 'string' ? detail : 'Проверьте заполненные поля.');
      }
      if (json === null) throw new Error(`По адресу ${url} отвечает не сервер архива.`);
      return json as T;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    media: (name: string) => `${url}/media/${encodeURIComponent(name)}`,
    avatarPage: (archive: ArchiveName) => `${url}/avatar#archive=${archive}`,
    state: (archive: ArchiveName) => request<ArchiveState>('GET', `/api/state?archive=${archive}`, undefined, 10_000),
    people: () => request<Someone[]>('GET', '/api/people', undefined, 10_000),
    ask: (archive: ArchiveName, question: string, history: Turn[]) =>
      request<Answer>('POST', '/api/ask', { archive, question, history }),
    transcribe: async (uri: string) =>
      (await request<{ text: string }>('POST', '/api/transcribe', await form({}, { file: uri }))).text,
    followup: async (question: string, answer: string) =>
      (await request<{ question: string | null }>('POST', '/api/followup', { question, answer })).question,
    addStory: async (archive: ArchiveName, fields: Record<string, string>, photo: string | null, audio: string | null) =>
      request<Story>('POST', '/api/stories', await form({ ...fields, archive }, { photo, audio })),
    deleteStory: (id: string) => request('DELETE', `/api/stories/${id}`),
    /** archive null добавляет нового человека. */
    savePerson: async (archive: ArchiveName | null, name: string, years: string, photo: string | null) =>
      (archive
        ? await request<{ id: string }>('POST', '/api/person', await form({ name, years, archive }, { photo }))
        : await request<{ id: string }>('POST', '/api/people', await form({ name, years }, { photo }))).id,
    cloneVoice: (archive: ArchiveName, stories: string[]) => request('POST', '/api/voice', { consent: true, archive, stories }),
    createAvatar: (archive: ArchiveName) => request('POST', '/api/avatar', { consent: true, archive }, 170_000),
    speech: async (archive: ArchiveName, text: string) =>
      (await request<{ file: string }>('POST', '/api/tts', { archive, text })).file,
    wipe: (archive: ArchiveName) => request('DELETE', `/api/archive?archive=${archive}`),
  };
}

export type Api = ReturnType<typeof createApi>;
