// Run after npm run build. Disposable Next production servers; no remote backends.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createServer } = require('node:net');
const { setTimeout: delay } = require('node:timers/promises');

const secret = 'local-synthetic-http-test-secret-not-for-deployment';
const auth = 'Basic ' + Buffer.from('access:' + secret).toString('base64');
const id = /^[\da-f-]{36}$/;

async function withServer(mode, test, extraEnv = {}) {
  const reservation = createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const { port } = reservation.address();
  await new Promise(resolve => reservation.close(resolve));
  const child = spawn(process.execPath, [
    require.resolve('next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', String(port),
  ], {
    env: { PATH: process.env.PATH, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1',
      APPLICATION_ACCESS_MODE: mode, DEPLOYMENT_ACCESS_SECRET: secret, AI_ANALYSIS_DISABLED: 'true', ...extraEnv },
    stdio: 'ignore',
  });
  const done = once(child, 'close');
  const get = (path, init = {}) => fetch(`http://127.0.0.1:${port}${path}`, {
    ...init, redirect: 'manual', signal: AbortSignal.timeout(2000),
  });
  try {
    let ready = false;
    for (let i = 0; i < 50 && child.exitCode === null; i++) {
      try { await (await get('/')).body.cancel(); ready = true; break; }
      catch { await delay(100); }
    }
    assert.ok(ready, 'Production server did not start');
    await test(get);
  } finally {
    child.kill('SIGTERM');
    const timer = setTimeout(() => child.kill('SIGKILL'), 2000);
    try { await done; } finally { clearTimeout(timer); }
  }
}

async function main() {
  const ai = { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' };
  await withServer('private', async get => {
    for (const [path, options] of [['/', {}], ['/api/analyze', ai], ['/api/poker-game/import', {}]]) {
      const response = await get(path, options);
      assert.equal(response.status, 401);
      assert.match(response.headers.get('www-authenticate'), /^Basic /);
      assert.match(response.headers.get('x-request-id'), id);
      assert.match(response.headers.get('cache-control'), /no-store/);
    }
    assert.equal((await get('/', { headers: { authorization: auth } })).status, 200);
    const english = await get('/en', { headers: { authorization: auth } });
    assert.equal(english.status, 200);
    assert.equal(english.headers.get('x-robots-tag'), 'noindex');
    assert.match(await (await get('/robots.txt')).text(), /Disallow: \/(?:\n|$)/);
    assert.doesNotMatch(await (await get('/sitemap.xml')).text(), /<loc>/);

  });
  await withServer('public', async get => {
    const page = await get('/');
    assert.equal(page.status, 200);
    const html = await page.text();
    const csp = page.headers.get('content-security-policy');
    assert.match(csp, /frame-ancestors 'none'/);
    assert.ok(csp.match(/'nonce-([^']+)'/)?.[1]);
    assert.match(page.headers.get('cache-control'), /no-store/);
    assert.ok(!html.includes(secret));
    assert.ok(!page.headers.has('set-cookie'));
    assert.equal(page.headers.get('x-robots-tag'), null);
    assert.match(html, /<html lang="pl"/);
    assert.match(html, /<title>Kalkulator equity/);
    assert.ok(/<link rel="canonical" href="https:\/\/poker-analyzer\.com\/?"/.test(html.split('</head>')[0]), 'Canonical missing from Polish document head');
    assert.match(html, /<link rel="alternate" hrefLang="en" href="https:\/\/poker-analyzer\.com\/en"/i);
    assert.match(html, /<a[^>]+href="\/en"/);
    const english = await get('/en', { headers: { 'x-pha-document-language': 'pl' } });
    assert.equal(english.status, 200);
    const en = await english.text();
    assert.match(en, /<html lang="en"/);
    assert.match(en, /<title>Poker Equity Calculator/);
    assert.match(en, /<h1>Poker Equity Calculator and Hand Analyzer<\/h1>/);
    assert.match(en, /<link rel="canonical" href="https:\/\/poker-analyzer\.com\/en"/);
    assert.ok(/<link rel="alternate" hrefLang="pl" href="https:\/\/poker-analyzer\.com\/?"/i.test(en.split('</head>')[0]), 'Polish alternate missing from English document head');
    assert.match(await (await get('/robots.txt')).text(), /Sitemap: https:\/\/poker-analyzer\.com\/sitemap\.xml/);
    const sitemap = await (await get('/sitemap.xml')).text();
    assert.match(sitemap, /<loc>https:\/\/poker-analyzer\.com\/en<\/loc>/);
    assert.match(sitemap, /hreflang="pl"/i);
    assert.doesNotMatch(sitemap, /poker-game-import|\/api\//);
    const importer = await (await get('/poker-game-import')).text();
    assert.match(importer, /<meta name="robots" content="noindex, nofollow"/);

    for (const [path, title] of [['/privacy', 'Polityka prywatności'], ['/contact', 'Kontakt']]) {
      assert.ok(html.includes('href="' + path + '"'));
      const info = await get(path);
      assert.equal(info.status, 200);
      assert.ok(!info.headers.has('set-cookie'));
      const body = await info.text();
      assert.ok(body.includes(title));
      assert.ok(body.includes('mailto:'));
    }
    const asset = html.match(/<script[^>]+src="(\/_next\/static\/[^"]+\.js)"/)?.[1];
    assert.ok(asset);
    assert.equal((await get(asset)).status, 200);
    assert.equal((await get(`${asset}.map`)).status, 404);
    assert.equal((await get('/api/ip-diagnostic', { method: 'POST' })).status, 404);
    assert.equal((await get('/.env.local')).status, 404);
    const invalid = await get('/api/analyze', { ...ai, headers: { 'content-type': 'text/plain' } });
    assert.equal(invalid.status, 415);
    assert.match(invalid.headers.get('x-request-id'), id);
    assert.equal((await get('/api/analyze', { ...ai, headers: { ...ai.headers, 'sec-fetch-site': 'cross-site' } })).status, 403);
    const disabled = await get('/api/analyze', { ...ai, headers: { ...ai.headers, 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'empty' } });
    assert.equal(disabled.status, 503);
    assert.equal((await disabled.json()).error, 'ai_disabled');
    const unconfigured = await get('/api/poker-game/import');
    assert.equal(unconfigured.status, 503);
    const error = await unconfigured.json();
    assert.deepEqual(Object.keys(error).sort(), ['error', 'message']);
    assert.equal(error.error, 'import_unavailable');
  });
  await withServer('public', async get => {
    const preview = await get('/en');
    assert.equal(preview.status, 200);
    assert.equal(preview.headers.get('x-robots-tag'), 'noindex');
    assert.match(await (await get('/robots.txt')).text(), /Disallow: \/(?:\n|$)/);
    assert.doesNotMatch(await (await get('/sitemap.xml')).text(), /<loc>/);
  }, { VERCEL: '1', VERCEL_ENV: 'preview' });
  console.log('PASS production HTTP smoke: bilingual SEO, public and private access, CSP, API origin rejection and safe responses.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
