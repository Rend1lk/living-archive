import { memo, useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

export type AvatarHandle = { speak: (text: string) => void; stop: () => void };
export type AvatarEvent = { type: 'ready' | 'talking' | 'silent' | 'closed' | 'failed' | 'error'; message?: string };

export const avatarSupported = true;

/** Аватар Anam работает через WebRTC, поэтому живёт на странице сервера внутри WebView. */
export const Avatar = memo(function Avatar({ url, ref, onEvent }: { url: string; ref: Ref<AvatarHandle>; onEvent: (e: AvatarEvent) => void }) {
  const source = useMemo(() => ({ uri: url }), [url]);
  const web = useRef<WebView<object>>(null);
  useImperativeHandle(ref, () => ({
    speak: (text) => web.current?.injectJavaScript(`window.speak(${JSON.stringify(text)}); true;`),
    stop: () => web.current?.injectJavaScript('window.stop(); true;'),
  }));
  return (
    <WebView<object>
      ref={web}
      source={source}
      style={styles.fill}
      containerStyle={StyleSheet.absoluteFill}
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      onError={() => onEvent({ type: 'failed', message: 'Не удалось открыть видеоаватар.' })}
      onMessage={(e) => onEvent(JSON.parse(e.nativeEvent.data))}
    />
  );
});

const styles = StyleSheet.create({ fill: { backgroundColor: 'transparent' } });
