import { IMPORT_COOKIE, readSharedGameImport, saveSharedGameImport, validateGameImport, importSessionToken } from './game-import-store';
import { AnalysisBodyError, readAnalysisBody, readBoundedBody } from './analyze-request-body';
import { awaitWithSignal, createDeadline, OperationCancelledError } from './request-cancellation';
import { BASIC_AUTH_CHALLENGE, checkAnalyzeAccess } from './analyze-access';
import { isJsonContentType } from './analyze-request-security';
import { createApiTelemetry } from './api-observability';

const IMPORT_UNAVAILABLE = 'Hand import is temporarily unavailable. Please try again later.';
/** Public channels must use TLS; configuration never comes from the request. */
export function safeImportOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return url.origin === value && (url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)));
  } catch { return false; }
}

function parseTransfer(raw: string): { nonce: string; token: string } | null {
  try {
    const body: unknown = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 2 ||
      !Object.hasOwn(body, 'nonce') || !Object.hasOwn(body, 'token')) return null;
    const { nonce, token } = body as Record<string, unknown>;
    return typeof nonce === 'string' && /^[a-f0-9]{32}$/.test(nonce) &&
      typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token) ? { nonce, token } : null;
  } catch { return null; }
}

export async function handleGameImport(request: Request): Promise<Response> {
  const { json } = createApiTelemetry('game_import');
  const fail = (status: number, error: string, message: string, headers?: Record<string, string>) =>
    json({ error, message }, status, headers);
  const deadline = createDeadline(request.signal, 12_000, 'request');
  try {
    const denied = await awaitWithSignal(deadline.signal, () => checkAnalyzeAccess(request));
    if (denied) return fail(denied.status, denied.error, 'Access to this service is unavailable.',
      denied.status === 401 ? { 'WWW-Authenticate': BASIC_AUTH_CHALLENGE } : undefined);
    if (request.method !== 'GET' && request.method !== 'POST') {
      return fail(405, 'method_not_allowed', 'Request method is not supported.', { Allow: 'GET, POST' });
    }
    if (new URL(request.url).search) return fail(400, 'invalid_request', 'Unexpected query parameters.');
    const { POKER_ANALYZER_ORIGIN: receiver, POKER_GAME_WEB_ORIGIN: web, POKER_GAME_SERVER_URL: backend,
      ANALYZER_TRANSFER_SECRET: secret } = process.env;
    if (!receiver || !web || !backend || !secret || !/^[!-~]{32,512}$/.test(secret) ||
      ![receiver, web, backend].every(safeImportOrigin) ||
      (process.env.VERCEL === '1' && [receiver, web, backend].some(origin => !origin.startsWith('https://'))) ||
      new URL(receiver).hostname === new URL(web).hostname) {
      return fail(503, 'import_unavailable', IMPORT_UNAVAILABLE);
    }
    const origin = request.headers.get('origin');
    const site = request.headers.get('sec-fetch-site');
    if ((origin !== null && origin !== receiver) || (site !== null && site !== 'same-origin') ||
      (request.method === 'POST' && origin !== receiver)) {
      return fail(403, 'request_origin_forbidden', 'This import request is not permitted.');
    }

    if (request.method === 'GET') {
      const cookie = request.headers.get('cookie');
      const hand = importSessionToken(cookie) ? await awaitWithSignal(deadline.signal, () => readSharedGameImport(cookie)) : null;
      return hand ? json(hand, 200) : fail(404, 'import_not_found', 'No active imported hand.');
    }

    if (!isJsonContentType(request.headers.get('content-type'))) {
      return fail(415, 'unsupported_media_type', 'Import requests must use application/json.');
    }
    const transfer = parseTransfer(await readAnalysisBody(request, deadline.signal, 5000, 2048));
    if (!transfer) return fail(400, 'invalid_transfer', 'Invalid hand transfer.');

    const upstream = createDeadline(deadline.signal, 5000, 'provider');
    let hand;
    try {
      const response = await awaitWithSignal(upstream.signal, () => fetch(new URL('/analysis/consume', backend), {
        method: 'POST', headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
        body: JSON.stringify({ ...transfer, audience: receiver }), cache: 'no-store', redirect: 'error', signal: upstream.signal,
      }));
      upstream.check();
      if (!response.ok) {
        if (response.body) void response.body.cancel().catch(() => {});
        if (response.status === 410) return fail(410, 'transfer_expired', 'Hand transfer expired. Start a new import.');
        return fail(response.status === 503 ? 503 : 502, 'import_unavailable', IMPORT_UNAVAILABLE);
      }
      hand = validateGameImport(JSON.parse(await readBoundedBody(response, upstream.signal, 2_000_000)));
      upstream.check();
    } catch (error) {
      if (error instanceof OperationCancelledError) throw error;
      return fail(502, 'invalid_import_response', IMPORT_UNAVAILABLE);
    } finally { upstream.dispose(); }

    deadline.check();
    const token = await awaitWithSignal(deadline.signal, () => saveSharedGameImport(hand));
    deadline.check();
    return json(hand, 201, { 'Set-Cookie': `${IMPORT_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=1800${receiver.startsWith('https:') ? '; Secure' : ''}` });
  } catch (error) {
    if (error instanceof OperationCancelledError) {
      return error.source === 'client' ? fail(400, 'invalid_request', 'Import was cancelled.') :
        fail(error.source === 'body' ? 408 : 504, 'timeout', 'Import took too long. Please try again.');
    }
    if (error instanceof AnalysisBodyError) {
      return error.code === 'request_too_large' ? fail(413, error.code, 'Import request is too large.') :
        fail(400, error.code, 'Import request could not be read.');
    }
    return fail(503, 'import_unavailable', IMPORT_UNAVAILABLE);
  } finally { deadline.dispose(); }
}
