import { describe, expect, it } from 'vitest';
import { markSplashSeen, splashSeen } from '../src/splash/gate';

const throwing = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('denied');
  },
};

describe('splash gate', () => {
  it('is seen only when value is 1', () => {
    expect(splashSeen({ getItem: () => '1' })).toBe(true);
    expect(splashSeen({ getItem: () => null })).toBe(false);
    expect(splashSeen({ getItem: () => '0' })).toBe(false);
  });

  it('treats null or throwing storage as not seen without throwing', () => {
    expect(splashSeen(null)).toBe(false);
    expect(splashSeen(throwing)).toBe(false);
  });

  it('marks seen with splashSeen=1 and never throws', () => {
    const calls: string[][] = [];
    markSplashSeen({ setItem: (k, v) => void calls.push([k, v]) });
    expect(calls).toEqual([['splashSeen', '1']]);
    expect(() => markSplashSeen(throwing)).not.toThrow();
    expect(() => markSplashSeen(null)).not.toThrow();
  });
});
