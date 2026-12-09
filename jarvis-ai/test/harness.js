'use strict';
let pass = 0, fail = 0;
const failures = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; failures.push(name + (extra ? ' :: ' + extra : '')); console.log('FAIL ' + name + (extra ? ' :: ' + extra : '')); }
}
function eq(name, a, b) { ok(name, JSON.stringify(a) === JSON.stringify(b), 'got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)); }
async function throwsCode(name, fn, code) {
  try { await fn(); ok(name, false, 'did not throw'); }
  catch (e) { ok(name, !code || e.code === code, 'code=' + (e && e.code) + ' msg=' + (e && e.message)); }
}
function summary(label) {
  console.log('\n' + (label || 'RESULT') + ' pass=' + pass + ' fail=' + fail);
  if (failures.length) { console.log('FAILURES:\n - ' + failures.join('\n - ')); process.exitCode = 1; }
  return { pass, fail, failures };
}
module.exports = { ok, eq, throwsCode, summary };
