/** 'demo' или id человека. */
export type ArchiveName = string;

/** Человек в списке: чьи рассказы, голос и аватар. */
export type Someone = { id: string; name: string; photo: string | null; hasVoice: boolean; hasAvatar: boolean; stories: number };

export type Person = { name: string; years: string; photo: string | null; fictional?: boolean };

export type Story = {
  id: string; title: string; question: string; year: string; place: string; text: string;
  photo?: string | null; audio?: string | null;
};

export type ArchiveState = {
  services: { llm: boolean; stt: boolean; voice: boolean; avatar: boolean };
  hasVoice: boolean;
  hasAvatar: boolean;
  person: Person;
  stories: Story[];
};

export type Source = { id: string; quote: string };
export type Answer = { found: boolean; answer: string; sources: Source[]; /** Ответа в рассказах нет, ИИ сказал от себя. */ invented?: boolean; warning?: string };
export type Turn = { question: string; answer: string };
