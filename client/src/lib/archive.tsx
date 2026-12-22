import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { type Api, createApi } from './api';
import { serverUrl } from './connection';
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
const api = createApi(serverUrl);

export function ArchiveProvider({ children }: { children: ReactNode }) {
  const [archive, setArchive] = useState<ArchiveName>('demo');
  const [state, setState] = useState<ArchiveState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const id = ++latest.current;
    try {
      const next = await api.state(archive);
      if (id !== latest.current) return; // пока ждали, выбрали другой архив
      setState(next);
      setError(null);
    } catch (e) {
      if (id !== latest.current) return;
      setError(e instanceof Error ? e.message : 'Не удалось загрузить архив.');
    }
  }, [archive]);

  useEffect(() => {
    reload();
  }, [reload]);

  const choose = useCallback((name: ArchiveName) => {
    setArchive((old) => {
      if (old !== name) setState(null);
      return name;
    });
  }, []);

  return (
    <Context.Provider value={{ api, archive, state, error, choose, reload }}>
      {children}
    </Context.Provider>
  );
}

export function useArchive() {
  const value = useContext(Context);
  if (!value) throw new Error('Нет ArchiveProvider');
  return value;
}
