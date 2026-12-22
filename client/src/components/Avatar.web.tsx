import type { Ref } from 'react';

import type { AvatarEvent, AvatarHandle } from './Avatar';

export const avatarSupported = false;

/** WebView в браузере нет: аватар доступен только на телефоне. */
export function Avatar(_: { url: string; ref: Ref<AvatarHandle>; onEvent: (e: AvatarEvent) => void }) {
  return null;
}
