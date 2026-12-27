import { useCallback, useEffect, useRef, useState } from 'react';
import { Asset } from 'expo-asset';
import { WebView, type WebViewProps } from 'react-native-webview';
import { Platform, View } from 'react-native';

/** `qr`: where the code sits in the image ([x, y, width, height], pixels). Without it the whole photo is read. */
export type QrPhotoJob = { id: number; image: string; qr?: readonly number[] };
export type QrPhotoReaderProps = { job?: QrPhotoJob; onText(id: number, text: string): void };

export function QrPhotoReader(props: QrPhotoReaderProps) {
  // Release the Android WebView and its OCR engine as soon as both passes finish.
  if (Platform.OS === 'android' && !props.job) return null;
  return <ReaderPage {...props} />;
}

function ReaderPage({ job, onText }: QrPhotoReaderProps) {
  const view = useRef<WebView<WebViewProps>>(null);
  const [uri, setUri] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  /** The photo the page already holds; megabytes that need not cross the bridge twice. */
  const held = useRef<string | undefined>(undefined);
  const fail = useCallback(() => setState('failed'), []);
  useEffect(() => {
    let active = true;
    async function load() {
      const [asset] = await Asset.loadAsync(require('../../../../assets/ocr/reader.html'));
      if (!asset.localUri?.startsWith('file://')) throw Error('Local OCR asset unavailable');
      if (active) setUri(asset.localUri);
    }
    void load().catch(() => { if (active) fail(); });
    return () => { active = false; };
  }, [fail]);
  useEffect(() => {
    if (!job) return;
    if (state === 'failed') onText(job.id, '');
    if (state !== 'ready') return;
    const image = held.current === job.image ? null : job.image;
    held.current = job.image;
    view.current?.injectJavaScript(`window.readQrPhoto(${job.id}, ${JSON.stringify(image)}, ${JSON.stringify(job.qr ?? null)}); true;`);
  }, [job, state, onText]);
  if (!uri) return null;
  return <View style={{ position: 'absolute', height: 1, width: 1, overflow: 'hidden' }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <WebView<WebViewProps> ref={view} source={{ uri }} allowFileAccess originWhitelist={['file://*']} scrollEnabled={false}
      onShouldStartLoadWithRequest={request => request.url === uri || request.url === 'about:blank'}
      onError={fail} onRenderProcessGone={fail} onContentProcessDidTerminate={fail} onMessage={({ nativeEvent }) => {
        const message = JSON.parse(nativeEvent.data);
        if (message.type === 'ready') setState('ready');
        else if (message.type === 'result') onText(message.id, typeof message.text === 'string' ? message.text : '');
      }} />
  </View>;
}
