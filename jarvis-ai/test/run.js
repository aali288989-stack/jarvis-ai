'use strict';
const { spawnSync } = require('child_process');
const path = require('path');
const files = ['engine.test.js', 'server.test.js', 'e2e.live.test.js', 'ui.test.js'];
let failed = 0;
for (const f of files) {
  console.log('\n########## ' + f + ' ##########');
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { stdio: 'inherit' });
  if (r.status !== 0) failed++;
}
console.log('\n' + (failed ? 'SUITE FAILED: ' + failed + ' file(s)' : 'ALL SUITES PASSED'));
process.exit(failed ? 1 : 0);
