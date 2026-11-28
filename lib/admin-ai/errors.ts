import { json } from '../server/http';

/** Contract $defs/errorResponse. `message` is English then Arabic, same style as lib/server/ratelimit.ts. */
const MESSAGES = {
  ai_disabled: 'Admin AI is turned off. | مساعد الإدارة الذكي متوقف.',
  forbidden: 'Your role may not use this tool. | دورك لا يسمح باستخدام هذه الأداة.',
  rate_limited: 'Too many requests. Please wait and try again. | طلبات كثيرة. انتظر ثم حاول مرة أخرى.',
  invalid_args: 'The tool arguments are not valid. | معاملات الأداة غير صالحة.',
  unknown_tool: 'There is no tool with this name. | لا توجد أداة بهذا الاسم.',
} as const;
export type AiErrorCode = keyof typeof MESSAGES;

export function aiError(status: number, error: AiErrorCode, requestId: string, extra: { detail?: string; reset_at?: string } = {}, headers: Record<string, string> = {}) {
  const message = extra.detail ? `${MESSAGES[error]} (${extra.detail})` : MESSAGES[error];
  return json({ error, message, request_id: requestId, ...(extra.reset_at ? { reset_at: extra.reset_at } : {}) }, status, headers);
}
