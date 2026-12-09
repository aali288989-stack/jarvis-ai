'use strict';

const { ProviderError } = require('../../lib/errors');

function openAiCompatible({ id, label, url, defaultModel, defaultBase }) {
  function buildRequest({ messages, system, model, apiKey, temperature, maxTokens, baseUrl }) {
    const all = [];
    if (system) all.push({ role: 'system', content: system });
    for (const m of messages) all.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.text });
    return {
      url: baseUrl ? String(baseUrl).replace(/\/+$/, '') + url.replace(/^https?:\/\/[^/]+/, '') : url,
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + apiKey },
      body: { model: model || defaultModel, messages: all, temperature: temperature === undefined ? 0.4 : temperature, max_tokens: maxTokens || 1024 }
    };
  }
  function parseResponse(json) {
    const choice = json && Array.isArray(json.choices) ? json.choices[0] : null;
    const text = choice && choice.message && typeof choice.message.content === 'string' ? choice.message.content.trim() : '';
    if (!text) throw new ProviderError('empty_response', label + ' returned no text.', { provider: id });
    return { text, usage: json.usage || null, model: json.model || null };
  }
  return { id, label, defaultModel, defaultBase, buildRequest, parseResponse };
}

module.exports = { openAiCompatible };
