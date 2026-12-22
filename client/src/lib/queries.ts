import { focusManager, QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { createApi } from './api';
import { serverUrl } from './connection';
import type { ArchiveName, Turn } from './types';

export const api = createApi(serverUrl);

// Сервер стоит в домашней сети, поэтому запросы не ждут появления интернета (networkMode).
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { networkMode: 'always', retry: 1, staleTime: 30_000 },
    mutations: { networkMode: 'always' },
  },
});

// На телефоне нет window: о возвращении в приложение сообщает AppState.
if (Platform.OS !== 'web') AppState.addEventListener('change', (status) => focusManager.setFocused(status === 'active'));

const ARCHIVE = ['archive'] as const;

export const useArchiveState = (archive: ArchiveName) =>
  useQuery({ queryKey: [...ARCHIVE, 'state', archive], queryFn: () => api.state(archive) });

export const usePeople = () => useQuery({ queryKey: [...ARCHIVE, 'people'], queryFn: () => api.people() });

/** Изменение архива. Готово, когда экраны получили новые данные. */
function useArchiveMutation<V, R>(mutationFn: (input: V) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => client.invalidateQueries({ queryKey: ARCHIVE }) });
}

type NewStory = { archive: ArchiveName; fields: Record<string, string>; photo: string | null; audio: string | null };
type NewPerson = { archive: ArchiveName | null; name: string; years: string; photo: string | null };

export const useAddStory = () => useArchiveMutation(({ archive, fields, photo, audio }: NewStory) => api.addStory(archive, fields, photo, audio));
export const useDeleteStory = () => useArchiveMutation((id: string) => api.deleteStory(id));
export const useSavePerson = () => useArchiveMutation(({ archive, name, years, photo }: NewPerson) => api.savePerson(archive, name, years, photo));
export const useCloneVoice = () => useArchiveMutation((v: { archive: ArchiveName; stories: string[] }) => api.cloneVoice(v.archive, v.stories));
export const useCreateAvatar = () => useArchiveMutation((archive: ArchiveName) => api.createAvatar(archive));
export const useWipe = () => useArchiveMutation((archive: ArchiveName) => api.wipe(archive));

export const useAsk = () =>
  useMutation({ mutationFn: (v: { archive: ArchiveName; question: string; history: Turn[] }) => api.ask(v.archive, v.question, v.history) });
export const useTranscribe = () => useMutation({ mutationFn: (uri: string) => api.transcribe(uri) });
export const useFollowup = () =>
  useMutation({ mutationFn: (v: { question: string; answer: string }) => api.followup(v.question, v.answer) });
export const useSpeech = () =>
  useMutation({ mutationFn: (v: { archive: ArchiveName; text: string }) => api.speech(v.archive, v.text) });
