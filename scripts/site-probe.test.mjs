import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspectSite } from '../site-probe.mjs';

const root = 'https://example.org';
function serve(url) {
  const missing = url.pathname === '/__concitech_missing_page__';
  const file = missing ? '/404.html' : url.pathname === '/' ? '/index.html' : url.pathname;
  const type = { html: 'text/html', xml: 'application/xml', txt: 'text/plain' }[file.split('.').pop()];
  return new Response(readFileSync(new URL('..' + file, import.meta.url)), {
    status: missing ? 404 : 200, headers: { 'Content-Type': type + '; charset=utf-8' },
  });
}

test('actual site files pass when missing routes use the error document', async () => {
  const results = await inspectSite(root, serve);
  assert.equal(results.length, 5);
  assert.ok(results.every(item => item.ok));
});

test('homepage fallback, ads on a 404, blocked requests and HTML instead of text fail', async () => {
  const results = await inspectSite(root, url => {
    if (url.pathname === '/robots.txt') throw new Error('blocked');
    return serve(new URL('/', root));
  });
  assert.deepEqual(results.map(result => result.ok), [true, false, false, false, false]);
  const adPage = await inspectSite(root, () => new Response('<script src="adsbygoogle.js"></script>', {
    status: 404, headers: { 'Content-Type': 'text/html' },
  }));
  assert.equal(adPage[1].ok, false);
});
