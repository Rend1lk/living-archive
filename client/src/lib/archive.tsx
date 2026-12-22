import { createContext, type ReactNode, useCallback, useContext, useState } from 'react';

import type { Api } from './api';
import { api, useArchiveState } from './queries';
import type { ArchiveName, ArchiveState } from './types';

type Value = {
  api: Api;
  archive: ArchiveName;
  state: ArchiveState | null;
  error: string | null;
  choose: (name: ArchiveName) => void;
  reload: () => Promise<void>;
};

const Context = createContext<Value | null>(null);

/** Какой архив открыт. Данные хранит React Query, см. queries.ts. */
export function ArchiveProvider({ children }: { children: ReactNode }) {
  const [archive, choose] = useState<ArchiveName>('demo');
  const { data, error, refetch } = useArchiveState(archive);
  const reload = useCallback(async () => {
    await refetch();
  }, [refetch]);

  return (
    <Context.Provider value={{ api, archive, state: data ?? null, error: error?.message ?? null, choose, reload }}>
      {children}
    </Context.Provider>
  );
}

export function useArchive() {
  const value = useContext(Context);
  if (!value) throw new Error('Нет ArchiveProvider');
  return value;
}
