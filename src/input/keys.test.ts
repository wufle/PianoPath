import { describe, expect, it } from 'vitest';
import { isTypingIn } from './useComputerKeys';

describe('computer keys as a piano', () => {
  it('stop for boxes you type in', () => {
    for (const type of ['', 'text', 'number', 'search']) expect(isTypingIn('INPUT', type)).toBe(true);
    expect(isTypingIn('TEXTAREA')).toBe(true);
    expect(isTypingIn('SELECT')).toBe(true);
    expect(isTypingIn('DIV', '', true)).toBe(true);
  });
  it('keep playing after a slider, checkbox or button was clicked', () => {
    for (const type of ['range', 'checkbox', 'radio', 'file']) expect(isTypingIn('INPUT', type)).toBe(false);
    expect(isTypingIn('BUTTON')).toBe(false);
    expect(isTypingIn('BODY')).toBe(false);
  });
});
