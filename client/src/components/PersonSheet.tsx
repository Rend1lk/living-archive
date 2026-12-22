import { useState } from 'react';

import { useArchive } from '../lib/archive';
import { toast } from '../lib/dialogs';
import { useSavePerson } from '../lib/queries';
import type { ArchiveName, Person } from '../lib/types';
import { Sheet } from './Sheet';
import { Button, Field, PhotoField } from './ui';

type Props = {
  open: boolean;
  onClose: () => void;
  /** Кого меняем. Без него шторка добавляет нового человека. */
  edit?: { archive: ArchiveName; person: Person };
};

export function PersonSheet({ open, onClose, edit }: Props) {
  const { api, choose } = useArchive();
  const { mutateAsync: savePerson } = useSavePerson();
  // null: поле не трогали, показываем сохранённое на сервере.
  const [nameDraft, setName] = useState<string | null>(null);
  const [yearsDraft, setYears] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const person = edit?.person;
  const name = nameDraft ?? person?.name ?? '';
  const years = yearsDraft ?? person?.years ?? '';

  const save = async () => {
    const id = await savePerson({ archive: edit?.archive ?? null, name, years, photo });
    if (!edit) setAdded(id);
    onClose();
    toast(edit ? 'Сохранено' : 'Человек добавлен');
  };
  const closed = () => {
    setName(null);
    setYears(null);
    setPhoto(null);
    // Смена человека пересоздаёт экран, поэтому сначала даём шторке закрыться.
    if (added) choose(added);
    setAdded(null);
  };

  return (
    <Sheet open={open} onClose={onClose} onClosed={closed} title={edit ? 'О человеке' : 'Новый человек'}>
      <PhotoField square label="Портрет" uri={photo} current={person?.photo && api.media(person.photo)} onChange={setPhoto} />
      <Field label="Имя" value={name} onChangeText={setName} maxLength={80} />
      <Field label="Об этом человеке одной строкой" value={years} onChangeText={setYears} maxLength={80} placeholder="родилась в 1950 году, Алматы" />
      <Button title={edit ? 'Сохранить' : 'Добавить'} onPress={save} disabled={!name.trim()} />
    </Sheet>
  );
}
