import { describe, expect, it } from 'vitest';
import { markSplashSeen, splashSeen } from '../src/splash/gate';
import {
  INTRO,
  OUTRO,
  REDUCED_MOTION_FRAME,
  SPLASH_HARD_CAP_MS,
  SPLASH_REDUCED_MS,
} from '../src/splash/markers';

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

describe('splash markers', () => {
  it('match the upstream manifest values', () => {
    expect(INTRO).toEqual([0, 72]);
    expect(OUTRO).toEqual([120, 135]);
    expect(REDUCED_MOTION_FRAME).toBe(72);
    expect(SPLASH_HARD_CAP_MS).toBe(3000);
    expect(SPLASH_REDUCED_MS).toBe(1500);
  });
});
