import { describe, expect, it } from 'vitest';
import { installWay, isLocalCopy } from './install';

const UA = {
  chromeWin:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
  edgeWin:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0',
  safariMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  chromeIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0 Mobile/15E148 Safari/604.1',
};

describe('installWay', () => {
  it('uses our button whenever the browser offers to install', () => {
    expect(installWay(UA.chromeWin, true)).toBe('button');
    expect(installWay(UA.edgeWin, true)).toBe('button');
  });

  it('points Chrome and Edge to the address bar until the offer arrives', () => {
    expect(installWay(UA.chromeWin, false)).toBe('chrome-menu');
    expect(installWay(UA.edgeWin, false)).toBe('chrome-menu');
  });

  it('gives Safari its own steps', () => {
    expect(installWay(UA.safariMac, false)).toBe('mac-safari');
    expect(installWay(UA.iphone, false)).toBe('ios');
    expect(installWay(UA.chromeIphone, false)).toBe('ios');
    // iPads ask for the desktop site and look like a Mac, but have a touch screen.
    expect(installWay(UA.safariMac, false, true)).toBe('ios');
  });

  it('suggests another browser for Firefox', () => {
    expect(installWay(UA.firefox, false)).toBe('other');
  });
});

describe('isLocalCopy', () => {
  it('spots the copy started on this computer', () => {
    expect(isLocalCopy('localhost')).toBe(true);
    expect(isLocalCopy('127.0.0.1')).toBe(true);
    expect(isLocalCopy('wufle.github.io')).toBe(false);
  });
});
