import { Asset } from 'expo-asset';
import { useEffect, useRef, useState } from 'react';
import type { QrPhotoReaderProps } from './qr-photo-reader';

export function QrPhotoReader({ job, onText }: QrPhotoReaderProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [html, setHtml] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  useEffect(() => {
    const abort = new AbortController();
    const asset = Asset.fromModule(require('../../../../assets/ocr/reader.html'));
    void fetch(asset.uri, { signal: abort.signal }).then(async response => {
      if (!response.ok) throw Error('OCR asset');
      const source = await response.text();
      if (!abort.signal.aborted) setHtml(source);
    }).catch(() => { if (!abort.signal.aborted) setState('failed'); });
    return () => abort.abort();
  }, []);
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      if (event.data?.type === 'ready') setState('ready');
      else if (event.data?.type === 'result') onText(event.data.id, typeof event.data.text === 'string' ? event.data.text : '');
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onText]);
  useEffect(() => {
    if (!job) return;
    if (state === 'failed') onText(job.id, '');
    if (state === 'ready') frame.current?.contentWindow?.postMessage({ type: 'read', id: job.id, image: job.image, qr: job.qr }, '*');
  }, [job, state, onText]);
  return html ? <iframe ref={frame} title="Đọc tên trên ảnh" sandbox="allow-scripts" srcDoc={html} hidden /> : null;
}
