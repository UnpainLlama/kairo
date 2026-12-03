import { describe, expect, it } from 'vitest';
import { boundedInt } from './validation';

describe('boundedInt', () => {
  it('uses the fallback when absent and accepts in-range integers', () => {
    expect(boundedInt(undefined, 24, 1, 50)).toBe(24);
    expect(boundedInt('50', 24, 1, 50)).toBe(50);
  });

  it('rejects out-of-range, fractional, signed, hex and exponent input', () => {
    for (const bad of ['0', '51', '1.5', '-1', '0x10', '1e1', ' 5', 'abc']) {
      expect(boundedInt(bad, 24, 1, 50)).toBeNull();
    }
  });
});
