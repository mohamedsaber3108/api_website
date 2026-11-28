import { describe, expect, it } from 'vitest';
import { fmtAmount } from '../lib/format';

describe('fmtAmount', () => {
  it('en: thousands separator, 2 decimals, currency code', () => {
    const s = fmtAmount(123456, 'EGP', 'en');
    expect(s).toContain('1,234.56');
    expect(s).toContain('EGP');
  });
  it('ar: project digit rule (ar-EG digits), currency code stays Latin', () => {
    const s = fmtAmount(123456, 'egp', 'ar');
    expect(s).toContain('EGP');
    expect(s).toMatch(/[٠-٩]/);
    expect(s).not.toMatch(/[0-9]/);
  });
  it('500 USD -> 5.00', () => {
    expect(fmtAmount(500, 'USD', 'en')).toContain('5.00');
    expect(fmtAmount(500, 'USD', 'en')).toContain('USD');
  });
  it('bad currency code does not throw', () => {
    expect(fmtAmount(500, 'x', 'en')).toBe('5.00 X');
  });
});
