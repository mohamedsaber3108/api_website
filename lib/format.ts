export type Lang = 'ar' | 'en';

/** One digit rule: the page locale decides. Arabic pages use ar-EG, English pages use en-US. */
export const localeFor = (lang: Lang): string => (lang === 'ar' ? 'ar-EG' : 'en-US');

export function fmtNum(n: number, lang: Lang, opts?: Intl.NumberFormatOptions): string {
  return Number.isFinite(n) ? n.toLocaleString(localeFor(lang), opts) : '—';
}

/** Charge amount: minor units (cents) + ISO currency, 2 decimals, currency shown as its code (EGP, SAR, USD) in both languages. Digits follow localeFor. */
export function fmtAmount(amountMinor: number, currency: string, lang: Lang): string {
  const code = currency.toUpperCase();
  try {
    return new Intl.NumberFormat(localeFor(lang), { style: 'currency', currency: code, currencyDisplay: 'code', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amountMinor / 100);
  } catch {
    return `${fmtNum(amountMinor / 100, lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${code}`; // shortcut: bad currency code, plain number + code
  }
}
