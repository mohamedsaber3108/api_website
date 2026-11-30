import { escapeHtml } from './email';

export type MailLang = 'ar' | 'en';
export type MailKind = 'verify_email' | 'reset_password';

/**
 * Language of a mail: the saved account preference (preferences JSON, key `lang`) first,
 * then the Accept-Language header (English only when it starts with "en"), else Arabic.
 */
export function mailLang(preferences?: string | null, request?: Request): MailLang {
  if (preferences) {
    try {
      const lang = (JSON.parse(preferences) as { lang?: unknown }).lang;
      if (lang === 'ar' || lang === 'en') return lang;
    } catch {
      // Bad JSON: fall through to the header.
    }
  }
  const header = (request?.headers.get('accept-language') || '').trim().toLowerCase();
  return header.startsWith('en') ? 'en' : 'ar';
}

// Placeholder (no HTML-special characters) swapped for the escaped, <bdi>-wrapped name.
const NAME_MARK = '\u0001NAME\u0001';

const COPY = {
  verify_email: {
    en: {
      subject: 'Verify your Wasl AI email',
      hi: (n: string) => `Hi ${n},`,
      lead: 'Confirm your email to finish setting up your Wasl AI account:',
      note: 'This link expires in 48 hours. If you did not sign up, ignore this message.',
      cta: 'Confirm email',
    },
    ar: {
      subject: 'أكّد بريدك الإلكتروني في وصل',
      hi: (n: string) => `مرحبًا ${n}،`,
      lead: 'أكّد بريدك الإلكتروني لإكمال إعداد حسابك في وصل:',
      note: 'ينتهي هذا الرابط خلال 48 ساعة. إذا لم تنشئ حسابًا، تجاهل هذه الرسالة.',
      cta: 'تأكيد البريد',
    },
  },
  reset_password: {
    en: {
      subject: 'Reset your Wasl AI password',
      hi: (n: string) => `Hi ${n},`,
      lead: 'Use this link to choose a new password:',
      note: 'The link expires in 1 hour. If you did not request this, you can ignore this message.',
      cta: 'Choose a new password',
    },
    ar: {
      subject: 'إعادة تعيين كلمة مرور وصل',
      hi: (n: string) => `مرحبًا ${n}،`,
      lead: 'استخدم هذا الرابط لاختيار كلمة مرور جديدة:',
      note: 'ينتهي الرابط خلال ساعة واحدة. إذا لم تطلب ذلك، تجاهل هذه الرسالة.',
      cta: 'اختيار كلمة مرور جديدة',
    },
  },
} as const;

/**
 * Subject, plain text and HTML for one mail. Every inserted value is escaped in the HTML.
 * `link` must be absolute (built from PUBLIC_BASE_URL by the caller).
 */
export function renderMail(kind: MailKind, lang: MailLang, v: { link: string; name?: string }) {
  const c = COPY[kind][lang];
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const align = lang === 'ar' ? 'right' : 'left';
  const text = `${v.name ? `${c.hi(v.name)}\n\n` : ''}${c.lead}\n${v.link}\n\n${c.note}`;
  const link = escapeHtml(v.link);
  const html =
    `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><title>${escapeHtml(c.subject)}</title></head>` +
    `<body dir="${dir}" style="margin:0;padding:24px;font-family:Tahoma,Arial,sans-serif;color:#111;background:#fff;text-align:${align}">` +
    `<div dir="${dir}" style="max-width:520px;margin:0 auto">` +
    (v.name ? `<p>${escapeHtml(c.hi(NAME_MARK)).replace(NAME_MARK, () => `<bdi>${escapeHtml(v.name ?? "")}</bdi>`)}</p>` : '') +
    `<p>${escapeHtml(c.lead)}</p>` +
    `<p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#111;color:#fff;text-decoration:none;border-radius:6px">${escapeHtml(c.cta)}</a></p>` +
    `<p dir="ltr" style="font-size:14px;text-align:left;word-break:break-all">${link}</p>` +
    `<p style="font-size:14px;color:#444">${escapeHtml(c.note)}</p>` +
    `</div></body></html>`;
  return { subject: c.subject, text, html };
}

export type NoticeKind = 'low_balance' | 'incident_opened' | 'security_alert';
export type NoticeVars = {
  /** Absolute link (built from PUBLIC_BASE_URL by the caller). */
  link: string;
  availableMicroUsd?: number;
  thresholdMicroUsd?: number;
  title?: string;
  body?: string;
  severity?: 'minor' | 'major' | 'critical';
  /** security_alert only. */
  rule?: 'login_failures' | 'privilege_change' | 'mfa_locked' | 'webhook_replay';
  count?: number;
  ref?: string;
};

const RULE_TEXT = {
  en: { login_failures: 'Repeated failed sign-ins for one account', privilege_change: 'An account role was changed', mfa_locked: 'An account was locked after failed MFA codes', webhook_replay: 'A payment webhook event arrived again after it was processed' },
  ar: { login_failures: 'محاولات دخول فاشلة متكررة لحساب واحد', privilege_change: 'تم تغيير دور حساب', mfa_locked: 'تم قفل حساب بعد رموز MFA خاطئة', webhook_replay: 'وصل حدث دفع مرة أخرى بعد معالجته' },
} as const;

const usd = (micro: number) => `$${(micro / 1e6).toFixed(4)}`;
const SEVERITY_WORD = { en: { minor: 'minor', major: 'major', critical: 'critical' }, ar: { minor: 'بسيط', major: 'كبير', critical: 'حرج' } } as const;

/** Bilingual notice mails (API-ENG-02): low balance and incident opened. Every inserted value is escaped in the HTML. */
export function renderNotice(kind: NoticeKind, lang: MailLang, v: NoticeVars) {
  const en = lang === 'en';
  const dir = en ? 'ltr' : 'rtl';
  const align = en ? 'left' : 'right';
  const title = (v.title ?? '').trim();
  const body = (v.body ?? '').trim();
  let subject: string;
  let lead: string;
  let cta: string;
  let note: string;
  if (kind === 'low_balance') {
    const a = usd(v.availableMicroUsd ?? 0);
    const t = usd(v.thresholdMicroUsd ?? 0);
    subject = en ? 'Your Wasl AI balance is low' : 'رصيدك في وصل منخفض';
    lead = en ? `Your available balance is ${a}, below your alert level of ${t}.` : `رصيدك المتاح ${a}، وهو أقل من حد التنبيه ${t}.`;
    cta = en ? 'Add credit' : 'أضف رصيدًا';
    note = en
      ? 'Requests are refused when the balance cannot cover them. We send this at most once a month. You can turn it off in your profile preferences.'
      : 'يُرفض أي طلب لا يغطيه الرصيد. نرسل هذا التنبيه مرة واحدة كحد أقصى في الشهر، ويمكنك إيقافه من تفضيلات ملفك الشخصي.';
  } else if (kind === 'security_alert') {
    const what = RULE_TEXT[lang][v.rule ?? 'privilege_change'];
    subject = (en ? `Security alert: ${what}` : `تنبيه أمني: ${what}`).slice(0, 120);
    lead = en ? `${what}.${v.count ? ` Count: ${v.count}.` : ''}${v.ref ? ` Reference: ${v.ref}.` : ''}` : `${what}.${v.count ? ` العدد: ${v.count}.` : ''}${v.ref ? ` المرجع: ${v.ref}.` : ''}`;
    cta = en ? 'Open the audit log' : 'افتح سجل التدقيق';
    note = en
      ? 'You get this mail because you are a Wasl AI admin. Security alerts cannot be turned off.'
      : 'تصلك هذه الرسالة لأنك مشرف في وصل. لا يمكن إيقاف التنبيهات الأمنية.';
  } else {
    const sev = SEVERITY_WORD[lang][v.severity ?? 'minor'];
    subject = (en ? `Incident opened: ${title}` : `حادثة جديدة: ${title}`).replace(/\s+/g, ' ').slice(0, 120);
    lead = en ? `A ${sev} incident was opened.` : `تم فتح حادثة (${sev}).`;
    cta = en ? 'View status' : 'عرض الحالة';
    note = en
      ? 'You get this mail because you are a Wasl AI admin. You can turn it off in your profile preferences.'
      : 'تصلك هذه الرسالة لأنك مشرف في وصل. يمكنك إيقافها من تفضيلات ملفك الشخصي.';
  }
  const detail = kind === 'incident_opened' ? `${title}\n${body}` : '';
  const text = `${lead}\n${detail ? `\n${detail}\n` : ''}\n${v.link}\n\n${note}`;
  const link = escapeHtml(v.link);
  const html =
    `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>` +
    `<body dir="${dir}" style="margin:0;padding:24px;font-family:Tahoma,Arial,sans-serif;color:#111;background:#fff;text-align:${align}">` +
    `<div dir="${dir}" style="max-width:520px;margin:0 auto">` +
    `<p>${escapeHtml(lead)}</p>` +
    (detail ? `<p style="white-space:pre-wrap"><strong><bdi>${escapeHtml(title)}</bdi></strong><br><bdi>${escapeHtml(body)}</bdi></p>` : '') +
    `<p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#111;color:#fff;text-decoration:none;border-radius:6px">${escapeHtml(cta)}</a></p>` +
    `<p dir="ltr" style="font-size:14px;text-align:left;word-break:break-all">${link}</p>` +
    `<p style="font-size:14px;color:#444">${escapeHtml(note)}</p>` +
    `</div></body></html>`;
  return { subject, text, html };
}
