import { describe, expect, it } from 'vitest';
import { floatTo16 } from './pcm';

describe('floatTo16', () => {
  it('turns −1…1 into 16-bit samples, clipping anything louder', () => {
    expect([...floatTo16(new Float32Array([0, 1, -1, 0.5, 2, -3]))]).toEqual([0, 32767, -32768, 16384, 32767, -32768]);
  });
});
