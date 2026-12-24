const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);

const { TEST_ACCESS_SECRET, AUTHORIZATION } = require('./test-support/deployment-auth.cjs');
const { handleGameImport } = require('./game-import-route.ts');
const { validateGameImport, IMPORT_COOKIE, saveGameImport } = require('./game-import-store.ts');
const { resolveImportedAnalysisRequest } = require('./game-import-analysis.ts');
const { requestOpenAIAnalysis } = require('./ai-provider.ts');
const { handleAnalyzeRequest } = require('./analyze-handler.ts');
const { RANGE_HANDS } = require('./range.ts');
const acePair = RANGE_HANDS.find(entry => entry.label === 'AA').key;
const hand = require('./test-support/game-import-reference-p3.json');

const root = 'http://127.0.0.1:3001';
const url = root + '/api/poker-game/import';
const transfer = { nonce: 'b'.repeat(32), token: 'a'.repeat(43) };
const marker = 'SYNTHETIC_PRIVATE_DETAIL';
function setup(t, mode = 'public') {
  const values = {
    APPLICATION_ACCESS_MODE: mode, DEPLOYMENT_ACCESS_SECRET: TEST_ACCESS_SECRET,
    POKER_ANALYZER_ORIGIN: root, POKER_GAME_WEB_ORIGIN: 'http://localhost:3000',
    POKER_GAME_SERVER_URL: 'http://localhost:4000', ANALYZER_TRANSFER_SECRET: marker.repeat(2),
    OPENAI_API_KEY: marker, AI_ANALYSIS_DISABLED: 'false',
    GAME_SHARED_REDIS_URL: undefined, GAME_SHARED_REDIS_REST_URL: undefined,
    GAME_SHARED_REDIS_REST_TOKEN: undefined, GAME_IMPORT_STORE_KEY: undefined,
  };
  for (const [k, v] of Object.entries(values)) {
    const old = process.env[k];
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
    t.after(() => { if (old === undefined) delete process.env[k]; else process.env[k] = old; });
  }
}
function post(body = JSON.stringify(transfer), headers = {}, target = url) {
  return new Request(target, { method: 'POST', headers: { origin: root, 'content-type': 'application/json; charset=utf-8', ...headers }, body });
}
function capture(t) {
  const values = [];
  for (const method of ['info', 'warn', 'error']) {
    const original = console[method];
    console[method] = (...args) => values.push(args);
    t.after(() => { console[method] = original; });
  }
  return values;
}

test('private and invalid access policies deny direct import without body reads or upstream access', async t => {
  setup(t, 'private');
  const fetch = t.mock.method(global, 'fetch', async () => assert.fail('Unexpected upstream request'));
  for (const init of [{}, { authorization: 'Basic invalid' }]) {
    const request = post(undefined, init);
    const response = await handleGameImport(request);
    assert.equal(response.status, 401);
    assert.match(response.headers.get('www-authenticate'), /^Basic /);
    assert.equal(request.bodyUsed, false);
  }
  const get = await handleGameImport(new Request(url));
  assert.equal(get.status, 401);
  process.env.APPLICATION_ACCESS_MODE = 'invalid';
  assert.equal((await handleGameImport(post(undefined, { authorization: AUTHORIZATION }))).status, 503);
  assert.equal(fetch.mock.callCount(), 0);
});

test('rejects invalid import types, extra fields, queries, Unicode byte overflow and cross-site origin before upstream', async t => {
  setup(t);
  const fetch = t.mock.method(global, 'fetch', async () => assert.fail('Unexpected upstream request'));
  for (const [request, expected] of [
    [post('{"nonce":4,"token":false}'), 400],
    [post(new Uint8Array([0xc3, 0x28])), 400],
    [post(JSON.stringify({ ...transfer, role: 'admin' })), 400],
    [post(JSON.stringify({ ...transfer, token: null })), 400],
    [post(JSON.stringify({ ...transfer, token: 'é'.repeat(1050) })), 413],
    [post(undefined, { 'content-type': 'text/plain' }), 415],
    [post(undefined, { 'sec-fetch-site': 'cross-site' }), 403],
    [post(undefined, { origin: 'https://other.example.test' }), 403],
    [post(undefined, {}, url + '?unused=true'), 400],
  ]) assert.equal((await handleGameImport(request)).status, expected);
  assert.equal(fetch.mock.callCount(), 0);
});

test('public import scopes reads to a single valid session and returns no-store', async t => {
  setup(t);
  const valid = saveGameImport(hand);
  const expired = saveGameImport(hand, 1);
  for (const cookie of ['', `${IMPORT_COOKIE}=${expired}`, `${IMPORT_COOKIE}=${valid}; ${IMPORT_COOKIE}=${valid}`]) {
    const response = await handleGameImport(new Request(url, { headers: { cookie } }));
    assert.equal(response.status, 404);
    assert.equal((await response.text()).includes(hand.handId), false);
  }
  const denied = await handleGameImport(new Request(url, { headers: { cookie: `${IMPORT_COOKIE}=${valid}`, 'sec-fetch-site': 'cross-site' } }));
  assert.equal(denied.status, 403);
  const response = await handleGameImport(new Request(url, { headers: { cookie: `${IMPORT_COOKIE}=${valid}` } }));
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.equal((await response.json()).handId, hand.handId);
  const otherHand = { ...hand, handId: '00000000-0000-4000-8000-000000000001' };
  const other = saveGameImport(otherHand);
  const selector = { importedHand: hand.handId, sequence: hand.decisions[0].sequence,
    language: 'en', villainId: 'p8', range: [acePair] };
  await assert.rejects(resolveImportedAnalysisRequest(selector,
    new Request(root, { headers: { cookie: `${IMPORT_COOKIE}=${other}` } })), /session expired/);
});

test('nested import payload rejects unexpected fields and malformed enumerated values', () => {
  for (const mutate of [
    h => { h.players[0].nickname = marker; },
    h => { h.actions[0].meaning = marker; },
    h => { h.decisions[0].legalActions.debug = marker; },
    h => { h.result.awards[0].debug = marker; },
    h => { h.pots[0].eligiblePlayerIds.push(h.pots[0].eligiblePlayerIds[0]); },
    h => { h.decisions[0].potOdds = '7.5'; },
  ]) {
    const sample = structuredClone(hand);
    mutate(sample);
    assert.throws(() => validateGameImport(sample), /Invalid Poker Game payload/);
  }
});

test('imported analysis validates client selectors before hitting the shared store', async t => {
  setup(t);
  process.env.GAME_IMPORT_STORE_KEY = Buffer.alloc(32, 7).toString('base64');
  process.env.GAME_SHARED_REDIS_REST_URL = 'https://redis.example.test';
  process.env.GAME_SHARED_REDIS_REST_TOKEN = marker;
  const fetch = t.mock.method(global, 'fetch', async () => assert.fail('Unexpected store request'));
  const r = new Request(root, { headers: { cookie: `${IMPORT_COOKIE}=${'a'.repeat(43)}` } });
  await assert.rejects(resolveImportedAnalysisRequest({ importedHand: hand.handId, sequence: -1, language: 'en', villainId: 'p8', range: [acePair] }, r), /Invalid imported analysis request/);
  assert.equal(fetch.mock.callCount(), 0);
});

test('bounds import upstream responses and never returns or logs upstream content', async t => {
  setup(t);
  const records = capture(t);
  const upstream = t.mock.method(global, 'fetch', async () => new Response(marker, { status: 500 }));
  const r = await handleGameImport(post(undefined, { 'x-request-id': marker }));
  assert.equal(r.status, 502);
  const id = r.headers.get('x-request-id');
  assert.match(id, /^[0-9a-f-]{36}$/);
  assert.doesNotMatch(await r.text(), new RegExp(marker));
  assert.doesNotMatch(JSON.stringify(records), new RegExp(marker));
  const e = JSON.parse(records[0][0]);
  assert.deepEqual(Object.keys(e).sort(), ['event', 'outcome', 'requestId', 'route', 'severity', 'status', 'timestamp'].sort());
  assert.equal(e.requestId, id);
  assert.equal(e.event, 'backend_failure');
  assert.ok(Number.isFinite(Date.parse(e.timestamp)));
  upstream.mock.mockImplementation(async () => new Response('a'.repeat(2_000_001)));
  assert.equal((await handleGameImport(post())).status, 502);
});

test('provider rejection logs exclude arbitrary provider metadata', async t => {
  setup(t);
  const records = capture(t);
  t.mock.method(global, 'fetch', async () => Response.json({
    error: { type: marker, code: marker, param: marker, message: marker },
  }, { status: 500 }));
  await assert.rejects(requestOpenAIAnalysis({ system: 'test', user: 'test' }, AbortSignal.timeout(1000)), { code: 'provider_error' });
  assert.doesNotMatch(JSON.stringify(records), new RegExp(marker));
  assert.ok(records.length);
});

test('unexpected analyze dependency error is contained and correlated', async t => {
  setup(t);
  const records = capture(t);
  const request = new Request(root + '/api/analyze', { method: 'POST', headers: {
    origin: root, 'content-type': 'application/json', 'x-request-id': marker,
  }, body: '{}' });
  const unrelated = async () => assert.fail('Paid admission/provider must not be used');
  const r = await handleAnalyzeRequest(request, unrelated, unrelated, {}, unrelated,
    async () => { throw new Error(marker); });
  assert.equal(r.status, 500);
  assert.deepEqual(await r.json(), { error: 'internal_error', message: 'AI analysis is temporarily unavailable. Please try again later.' });
  assert.equal(JSON.parse(records[0][0]).requestId, r.headers.get('x-request-id'));
  assert.doesNotMatch(JSON.stringify(records), new RegExp(marker));
});
