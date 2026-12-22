import { createContext, type ReactNode, useCallback, useContext, useState } from 'react';

import type { Api } from './api';
import { api, useArchiveState, usePeople } from './queries';
import type { ArchiveName, ArchiveState, Someone } from './types';

type Value = {
  api: Api;
  archive: ArchiveName;
  /** Все люди, кроме «Примера». */
  people: Someone[];
  /** С кем работают запись и настройки: открытый человек, а при открытом «Примере» последний выбранный. */
  own: ArchiveName;
  state: ArchiveState | null;
  error: string | null;
  choose: (name: ArchiveName) => void;
  reload: () => Promise<void>;
};

const Context = createContext<Value | null>(null);

/** Имя для кнопок и подписей, пока человек не назван. */
export const nameOf = (someone?: { name: string }) => someone?.name || 'Без имени';

/** Какой архив открыт. Данные хранит React Query, см. queries.ts. */
export function ArchiveProvider({ children }: { children: ReactNode }) {
  const [archive, setArchive] = useState<ArchiveName>('demo');
  const [last, setLast] = useState<ArchiveName | null>(null);
  const { data: people = [], refetch: refetchPeople } = usePeople();
  const own = people.some((p) => p.id === last) || !people.length ? last ?? 'mine' : people[0].id;
  const choose = useCallback((name: ArchiveName) => {
    setArchive(name);
    if (name !== 'demo') setLast(name);
  }, []);
  const { data, error, refetch } = useArchiveState(archive);
  const reload = useCallback(async () => {
    await Promise.all([refetch(), refetchPeople()]);
  }, [refetch, refetchPeople]);

  return (
    <Context.Provider value={{ api, archive, people, own, state: data ?? null, error: error?.message ?? null, choose, reload }}>
      {children}
    </Context.Provider>
  );
}

export function useArchive() {
  const value = useContext(Context);
  if (!value) throw new Error('Нет ArchiveProvider');
  return value;
}
