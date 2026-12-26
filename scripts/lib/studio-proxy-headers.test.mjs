import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  buildUpstreamHeaders,
  collectTrustedHosts,
} from './studio-proxy-headers.mjs';

const require = createRequire(import.meta.url);
const {
  validateSameOrigin,
} = require('../../node_modules/@remotion/studio-server/dist/preview-server/validate-same-origin.js');

const DEV_HOST = 'ais-dev-example-123.europe-west2.run.app';
const PRE_HOST = 'ais-pre-example-123.europe-west2.run.app';

test('collectTrustedHosts extracts APP_URL, NG_ALLOWED_HOSTS, and dev/pre counterpart', () => {
  const hosts = collectTrustedHosts({
    APP_URL: `https://${DEV_HOST}`,
    NG_ALLOWED_HOSTS: `${DEV_HOST}, custom.example.com`,
  });
  assert.equal(hosts.has(DEV_HOST), true);
  assert.equal(hosts.has(PRE_HOST), true);
  assert.equal(hosts.has('custom.example.com'), true);
});

test('proxied POST from trusted AI Studio origin passes Remotion validateSameOrigin even without x-forwarded-host', () => {
  const trusted = collectTrustedHosts({ APP_URL: `https://${DEV_HOST}` });
  const headers = buildUpstreamHeaders(
    {
      host: 'localhost:3000',
      origin: `https://${DEV_HOST}`,
    },
    trusted,
  );
  assert.equal(headers.host, DEV_HOST);
  assert.doesNotThrow(() => validateSameOrigin({ method: 'POST', headers }));
});

test('proxied POST from shared ais-pre preview origin passes Remotion validateSameOrigin', () => {
  const trusted = collectTrustedHosts({ APP_URL: `https://${DEV_HOST}` });
  const headers = buildUpstreamHeaders(
    {
      host: '127.0.0.1:3000',
      origin: `https://${PRE_HOST}`,
    },
    trusted,
  );
  assert.equal(headers.host, PRE_HOST);
  assert.doesNotThrow(() => validateSameOrigin({ method: 'POST', headers }));
});

test('x-forwarded-host strips default :443 port and satisfies validateSameOrigin', () => {
  const headers = buildUpstreamHeaders(
    {
      host: 'localhost:3000',
      'x-forwarded-host': 'preview.example.com:443',
      'x-forwarded-proto': 'https',
      origin: 'https://preview.example.com',
    },
    new Set(),
  );
  assert.equal(headers.host, 'preview.example.com');
  assert.doesNotThrow(() => validateSameOrigin({ method: 'POST', headers }));
});

test('direct localhost POST keeps Host and passes validateSameOrigin', () => {
  const trusted = collectTrustedHosts({ APP_URL: `https://${DEV_HOST}` });
  const headers = buildUpstreamHeaders(
    {
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
    },
    trusted,
  );
  assert.equal(headers.host, 'localhost:3000');
  assert.doesNotThrow(() => validateSameOrigin({ method: 'POST', headers }));
});

test('untrusted cross-origin POST is still rejected by Remotion validateSameOrigin', () => {
  const trusted = collectTrustedHosts({ APP_URL: `https://${DEV_HOST}` });
  const headers = buildUpstreamHeaders(
    {
      host: 'localhost:3000',
      origin: 'https://evil.example.com',
    },
    trusted,
  );
  assert.equal(headers.host, 'localhost:3000');
  assert.throws(
    () => validateSameOrigin({ method: 'POST', headers }),
    /Request from different origin not allowed/,
  );
});
