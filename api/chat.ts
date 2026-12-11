import type { IncomingMessage, ServerResponse } from 'node:http';
import { forwardToCloudRun, readJsonBody, sendJson } from './_lib/cloudRunProxy.js';
import { enforceBestEffortIpRateLimit } from './_lib/chatSecurity.js';

const MAX_QUESTION_LENGTH = 1000;

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(
      res,
      405,
      { detail: `Method ${req.method ?? 'UNKNOWN'} not allowed. Expected POST.` },
      { Allow: 'POST' }
    );
    return;
  }

  // Best-effort per-IP rate limiting (5 requests per minute per IP)
  const rateLimit = enforceBestEffortIpRateLimit(req);
  if (!rateLimit.ok) {
    sendJson(
      res,
      rateLimit.statusCode,
      { detail: rateLimit.error },
      rateLimit.retryAfterSeconds ? { 'Retry-After': String(rateLimit.retryAfterSeconds) } : undefined
    );
    return;
  }

  // Parse and validate JSON body + question length (max 1000 characters)
  let rawBody: string;
  try {
    rawBody = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, {
      detail: err instanceof Error ? err.message : 'Invalid JSON request body.',
    });
    return;
  }

  try {
    const parsed = JSON.parse(rawBody) as { question?: unknown };
    if (typeof parsed.question !== 'string' || !parsed.question.trim()) {
      sendJson(res, 400, { detail: 'A non-empty "question" string is required.' });
      return;
    }
    if (parsed.question.trim().length > MAX_QUESTION_LENGTH) {
      sendJson(res, 400, {
        detail: `Question exceeds maximum length of ${MAX_QUESTION_LENGTH} characters.`,
      });
      return;
    }
  } catch {
    sendJson(res, 400, { detail: 'Invalid JSON request body.' });
    return;
  }

  await forwardToCloudRun({
    req,
    res,
    allowedMethod: 'POST',
    upstreamPath: '/api/chat',
    rawBody,
  });
}
