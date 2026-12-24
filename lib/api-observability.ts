import { API_SECURITY_HEADERS } from './security-headers';

type Route = 'analyze' | 'game_import' | 'middleware';
function eventFor(status: number) {
  if (status >= 500) return 'backend_failure';
  if (status === 401) return 'authentication_failed';
  if (status === 403 || status === 404) return 'access_denied';
  if (status === 429) return 'request_limited';
  return 'invalid_request';
}

/** No request headers, payload, IP, exception text or user-controlled identifiers. */
export function createApiTelemetry(route: Route) {
  const requestId = crypto.randomUUID();
  function record(status: number) {
    if (status < 400) return;
    const severity = status >= 500 ? 'error' : status === 401 || status === 403 || status === 429 ? 'warn' : 'info';
    console[severity](JSON.stringify({
      timestamp: new Date().toISOString(), event: eventFor(status), severity,
      requestId, route, status, outcome: 'rejected',
    }));
  }
  function json(body: unknown, status: number, extra: Record<string, string> = {}) {
    record(status);
    return new Response(JSON.stringify(body), { status, headers: {
      ...API_SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store', ...extra, 'X-Request-Id': requestId,
    } });
  }
  return { requestId, record, json };
}
