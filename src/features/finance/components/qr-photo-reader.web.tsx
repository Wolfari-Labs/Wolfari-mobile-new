import { Asset } from 'expo-asset';
import { useEffect, useRef, useState } from 'react';
import type { QrPhotoReaderProps } from './qr-photo-reader';

export function QrPhotoReader({ image, qr, onText }: QrPhotoReaderProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [html, setHtml] = useState('');
  useEffect(() => {
    const abort = new AbortController();
    const asset = Asset.fromModule(require('../../../../assets/ocr/reader.html'));
    void fetch(asset.uri, { signal: abort.signal }).then(async response => {
      if (!response.ok) throw Error('OCR asset');
      const source = await response.text();
      if (!abort.signal.aborted) setHtml(source);
    }).catch(() => { if (!abort.signal.aborted) onText(''); });
    function receive(event: MessageEvent) {
      const target = frame.current?.contentWindow;
      if (!target || event.source !== target) return;
      if (event.data?.type === 'ready') target.postMessage({ image, qr }, '*');
      else if (event.data?.type === 'result') onText(typeof event.data.text === 'string' ? event.data.text : '');
    }
    window.addEventListener('message', receive);
    return () => { abort.abort(); window.removeEventListener('message', receive); };
  }, [image, qr, onText]);
  return html ? <iframe ref={frame} title="Đọc tên trên ảnh" sandbox="allow-scripts" srcDoc={html} hidden /> : null;
}
