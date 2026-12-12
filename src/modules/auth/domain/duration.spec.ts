import { describe, expect, it } from 'vitest';
import { durationToMilliseconds } from './duration.js';

describe('durationToMilliseconds', () => {
  it.each([
    ['30s', 30_000],
    ['15m', 900_000],
    ['1h', 3_600_000],
    ['7d', 604_800_000],
  ])('converts %s to %d milliseconds', (duration, expected) => {
    expect(durationToMilliseconds(duration)).toBe(expected);
  });

  it.each(['tomorrow', '1', '1x', '', 'h'])(
    'rejects the invalid duration %s',
    (duration) => {
      expect(() => durationToMilliseconds(duration)).toThrow(
        /Invalid duration/,
      );
    },
  );
});
