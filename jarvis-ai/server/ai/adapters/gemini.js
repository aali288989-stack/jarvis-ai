'use strict';

const { ProviderError } = require('../../lib/errors');

const DEFAULT_MODEL = 'gemini-2.0-flash';

const DEFAULT_BASE = 'https://generativelanguage.googleapis.com';

function buildRequest({ messages, system, model, apiKey, temperature, maxTokens, baseUrl }) {
  const contents = messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] }));
  const body = {
    contents,
    generationConfig: { temperature: temperature === undefined ? 0.4 : temperature, maxOutputTokens: maxTokens || 1024 }
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  return {
    url: String(baseUrl || DEFAULT_BASE).replace(/\/+$/, '') + '/v1beta/models/' + encodeURIComponent(model || DEFAULT_MODEL) + ':generateContent?key=' + encodeURIComponent(apiKey),
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body
  };
}

function parseResponse(json) {
  const cand = json && Array.isArray(json.candidates) ? json.candidates[0] : null;
  const parts = cand && cand.content && Array.isArray(cand.content.parts) ? cand.content.parts : [];
  const text = parts.map(p => p && p.text ? p.text : '').join('').trim();
  if (!text) throw new ProviderError('empty_response', 'Gemini returned no text.', { provider: 'gemini' });
  return { text, usage: json.usageMetadata || null, model: (json.modelVersion || null) };
}

module.exports = { id: 'gemini', label: 'Google Gemini', defaultModel: DEFAULT_MODEL, defaultBase: DEFAULT_BASE, buildRequest, parseResponse };
