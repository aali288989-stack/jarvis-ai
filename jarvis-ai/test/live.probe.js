'use strict';

/*
 * LIVE provider probe — makes real calls to the real vendor APIs.
 * It only runs providers that have keys in the environment.
 * Run:  cd jarvis-ai && node test/live.probe.js
 * or:   GEMINI_API_KEY=... node test/live.probe.js
 *
 * Without credentials it prints NOT CONFIGURED and exits 0, so it never
 * pretends a provider was verified.
 */

const { loadEnv } = require('../server/lib/env');
const { createProviderManager } = require('../server/ai/providerManager');
const { createLogger } = require('../server/lib/logger');

(async () => {
  const env = loadEnv();
  const logger = createLogger({ sink: () => {} });
  const pm = createProviderManager({ env, logger });
  const providers = pm.listProviders();
  const configured = providers.filter(p => p.configured);

  console.log('JARVIS AI — live provider probe');
  console.log('time: ' + new Date().toISOString());
  console.log('');
  for (const p of providers) {
    console.log((p.configured ? '[CONFIGURED] ' : '[NOT CONFIGURED] ') + p.label + ' (' + p.id + ')' + (p.configured ? ' · keys: ' + p.keyCount + ' · model: ' + p.model : ''));
  }
  console.log('');

  if (!configured.length) {
    console.log('No provider keys found. Nothing was tested.');
    console.log('Set at least one of: GEMINI_API_KEY, OPENROUTER_API_KEY, GROK_API_KEY, OPENAI_API_KEY');
    console.log('Result: NOT CONFIGURED (no live call made)');
    process.exit(0);
  }

  let pass = 0, fail = 0;
  for (const p of configured) {
    process.stdout.write('testing ' + p.id + ' ... ');
    try {
      const r = await pm.test(p.id);
      const res = r.results[0];
      if (res.ok) {
        pass++;
        console.log('PASS · model=' + (res.model || p.model) + ' · reply="' + String(res.text || '').slice(0, 40) + '"');
      } else {
        fail++;
        console.log('FAIL · ' + (res.code || 'error') + ' · ' + res.error);
      }
    } catch (e) {
      fail++;
      console.log('FAIL · ' + (e && e.message));
    }
  }

  console.log('');
  const st = pm.status();
  console.log('aggregate status: ' + st.connection + ' · verified=' + st.verified + ' · healthy=' + st.healthyCount + '/' + st.configuredCount);
  console.log('LIVE RESULT pass=' + pass + ' fail=' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('PROBE ERROR', e); process.exit(2); });
