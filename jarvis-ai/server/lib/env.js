'use strict';

const fs = require('fs');
const path = require('path');

function parseEnv(text) {
  const out = {};
  String(text || '').split(/\r?\n/).forEach(line => {
    line = line.trim();
    if (!line || line.startsWith('#')) return;
    const i = line.indexOf('=');
    if (i < 1) return;
    const key = line.slice(0, i).trim();
    let val = line.slice(i + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    out[key] = val;
  });
  return out;
}

function loadEnv(overrides) {
  const env = Object.assign({}, process.env);
  const candidates = [
    process.env.JARVIS_ENV_FILE,
    path.join(__dirname, '..', '..', '.env'),
    path.join(process.cwd(), '.env')
  ].filter(Boolean);
  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue;
      const parsed = parseEnv(fs.readFileSync(file, 'utf8'));
      for (const k of Object.keys(parsed)) if (env[k] === undefined || env[k] === '') env[k] = parsed[k];
    } catch (e) {}
  }
  if (overrides) Object.assign(env, overrides);
  return env;
}

function splitKeys(value) {
  return String(value || '')
    .split(/[,;\n]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

module.exports = { loadEnv, parseEnv, splitKeys };
