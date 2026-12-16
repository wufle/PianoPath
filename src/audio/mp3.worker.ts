/**
 * Turns a recording into an MP3 as it comes in, away from the page so the
 * band's timing isn't disturbed. Uses lamejs (LGPL-3.0), a JavaScript version
 * of the LAME MP3 encoder.
 *
 * Messages in: start (sample rate, bit rate), data (left and right samples),
 * end. Message out: done, with the MP3 file.
 */
import { Mp3Encoder } from '@breezystack/lamejs';
import { floatTo16 } from './pcm';

type Message =
  | { type: 'start'; sampleRate: number; kbps: number }
  | { type: 'data'; left: Float32Array; right: Float32Array }
  | { type: 'end' };

let encoder: Mp3Encoder | null = null;
let parts: Uint8Array<ArrayBuffer>[] = [];

self.onmessage = (e: MessageEvent<Message>) => {
  const m = e.data;
  if (m.type === 'start') {
    encoder = new Mp3Encoder(2, m.sampleRate, m.kbps);
    parts = [];
  } else if (m.type === 'data' && encoder) {
    const out = encoder.encodeBuffer(floatTo16(m.left), floatTo16(m.right));
    if (out.length) parts.push(out.slice());
  } else if (m.type === 'end' && encoder) {
    const out = encoder.flush();
    if (out.length) parts.push(out.slice());
    const blob = new Blob(parts, { type: 'audio/mpeg' });
    parts = [];
    encoder = null;
    self.postMessage({ type: 'done', blob });
  }
};
