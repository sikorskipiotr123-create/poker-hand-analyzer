import { MAX_ANALYSIS_BODY_BYTES } from './ai-analysis';
import { awaitWithSignal, createDeadline, throwIfCancelled } from './request-cancellation';

export class AnalysisBodyError extends Error {
  constructor(readonly code: 'invalid_request' | 'request_too_large') { super(code); }
}

/** Cancellation never waits for a potentially stalled underlying stream cancel callback. */
export async function readAnalysisBody(request: Request, signal: AbortSignal, deadlineMs: number, maxBytes = MAX_ANALYSIS_BODY_BYTES): Promise<string> {
  const deadline = createDeadline(signal, deadlineMs, 'body');
  try { return await readBoundedBody(request, deadline.signal, maxBytes, deadline.check); }
  finally { deadline.dispose(); }
}

/** Bounds actual UTF-8 bytes for request and upstream response bodies. */
export async function readBoundedBody(message: Request | Response, signal: AbortSignal, maxBytes: number, check = () => throwIfCancelled(signal)): Promise<string> {
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let complete = false;
  try {
    check();
    reader = message.body?.getReader();
    if (!reader) throw new AnalysisBodyError('invalid_request');
    const length = message.headers.get('content-length');
    if (length && Number(length) > maxBytes) throw new AnalysisBodyError('request_too_large');
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      check();
      const { done, value } = await awaitWithSignal(signal, () => reader!.read());
      check();
      if (done) { complete = true; break; }
      total += value.byteLength;
      if (total > maxBytes) throw new AnalysisBodyError('request_too_large');
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { throw new AnalysisBodyError('invalid_request'); }
  } finally {
    if (reader) {
      if (!complete) void reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }
}
