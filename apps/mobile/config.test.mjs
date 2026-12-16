// node --test apps/mobile (no packages needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appConfig } from './config.mjs';

const env = { YX_APP_ORIGIN: 'https://app.example.test', YX_API_ORIGIN: 'https://api.example.test' };

test('our origin only, no cleartext, the plugin told both origins', () => {
  const c = appConfig(env);
  assert.equal(c.server.url, 'https://app.example.test/yx');
  assert.deepEqual(c.server.allowNavigation, ['app.example.test']);
  assert.equal(c.server.cleartext, false);
  assert.equal(c.android.allowMixedContent, false);
  assert.deepEqual(c.plugins.DeviceKey, { appOrigin: 'https://app.example.test', apiOrigin: 'https://api.example.test' });
  assert.equal(c.android.webContentsDebuggingEnabled, false);
  assert.equal(c.plugins.CapacitorSQLite.androidIsEncryption, true); // the offline queue is encrypted
});

test('refuses http, paths, wildcards and missing origins', () => {
  assert.throws(() => appConfig({ ...env, YX_APP_ORIGIN: 'http://app.example.test' }), /https/);
  assert.throws(() => appConfig({ ...env, YX_APP_ORIGIN: 'https://app.example.test/yx' }), /bare https origin/);
  assert.throws(() => appConfig({ ...env, YX_API_ORIGIN: 'https://*.example.test' }));
  assert.throws(() => appConfig({ YX_APP_ORIGIN: env.YX_APP_ORIGIN }), /YX_API_ORIGIN is not set/);
});
