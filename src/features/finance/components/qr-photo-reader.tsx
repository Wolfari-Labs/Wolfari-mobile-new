import { useEffect, useRef, useState } from 'react';
import { Asset } from 'expo-asset';
import { WebView, type WebViewProps } from 'react-native-webview';
import { View } from 'react-native';

/** `qr`: where the code sits in the image ([x, y, width, height], pixels), painted out before reading. */
export type QrPhotoReaderProps = { image: string; qr?: readonly number[]; onText(text: string): void };

export function QrPhotoReader({ image, qr, onText }: QrPhotoReaderProps) {
  const view = useRef<WebView<WebViewProps>>(null);
  const [uri, setUri] = useState('');
  useEffect(() => {
    let active = true;
    async function load() {
      const [asset] = await Asset.loadAsync(require('../../../../assets/ocr/reader.html'));
      if (!asset.localUri?.startsWith('file://')) throw Error('Local OCR asset unavailable');
      if (active) setUri(asset.localUri);
    }
    void load().catch(() => { if (active) onText(''); });
    return () => { active = false; };
  }, [onText]);
  if (!uri) return null;
  return <View style={{ height: 1, width: 1, overflow: 'hidden' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <WebView<WebViewProps> ref={view} source={{ uri }} allowFileAccess originWhitelist={['file://*']} scrollEnabled={false}
      onShouldStartLoadWithRequest={request => request.url === uri || request.url === 'about:blank'}
      onError={() => onText('')} onMessage={({ nativeEvent }) => {
        const message = JSON.parse(nativeEvent.data);
        if (message.type === 'ready') view.current?.injectJavaScript(`window.readQrPhoto(${JSON.stringify(image)}, ${JSON.stringify(qr ?? null)}); true;`);
        else if (message.type === 'result') onText(typeof message.text === 'string' ? message.text : '');
      }} />
  </View>;
}
