'use strict';

const { ProviderError } = require('../lib/errors');

function classifyStatus(status) {
  if (status === 401 || status === 403) return { code: 'auth', retryable: false };
  if (status === 429) return { code: 'quota', retryable: false };
  if (status === 408 || status >= 500) return { code: 'server', retryable: true };
  if (status === 400 || status === 404 || status === 422) return { code: 'invalid_request', retryable: false };
  return { code: 'http_' + status, retryable: false };
}

function createHttp(opts = {}) {
  const fetchFn = opts.fetchFn || globalThis.fetch;
  const timeoutMs = opts.timeoutMs || 30000;

  async function requestJson({ url, method = 'POST', headers = {}, body, provider, timeout }) {
    if (typeof fetchFn !== 'function') throw new ProviderError('network', 'No fetch implementation available.', { provider });
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeout || timeoutMs) : null;
    let res;
    try {
      res = await fetchFn(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctrl ? ctrl.signal : undefined });
    } catch (err) {
      if (timer) clearTimeout(timer);
      const aborted = err && (err.name === 'AbortError' || /abort/i.test(String(err.message)));
      throw new ProviderError(aborted ? 'timeout' : 'network', aborted ? 'Request timed out.' : 'Network request failed.', { provider, retryable: true });
    }
    if (timer) clearTimeout(timer);
    let text = '';
    try { text = await res.text(); } catch (e) { text = ''; }
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }
    if (!res.ok) {
      const info = classifyStatus(res.status);
      const detail = json && (json.error && (json.error.message || json.error) || json.message) || text.slice(0, 300) || res.statusText;
      throw new ProviderError(info.code, String(detail || 'Provider request failed.').slice(0, 500), {
        provider, status: res.status, retryable: info.retryable, body: json
      });
    }
    if (json === null) throw new ProviderError('invalid_response', 'Provider returned a non-JSON response.', { provider, retryable: false });
    return json;
  }

  return { requestJson };
}

module.exports = { createHttp, classifyStatus };
