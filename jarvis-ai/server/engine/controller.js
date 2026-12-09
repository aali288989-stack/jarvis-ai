'use strict';

const { parseCommand, detectLanguage } = require('./commandRouter');
const { validateAction } = require('./executor');
const { buildContext } = require('./contextManager');
const { createToolRegistry } = require('../tools/registry');

function createAIController({ providerManager, logger, memoryManager } = {}) {
  if (!providerManager) throw new Error('providerManager is required');

  async function chat(payload = {}) {
    const started = Date.now();
    const message = String(payload.message || '').trim();
    const language = detectLanguage(message);
    const parsed = parseCommand(message);

    if (parsed.kind === 'command') {
      const action = validateAction(parsed.action);
      logger.info('command.parsed', { action: action.name, language, ms: Date.now() - started });
      return {
        kind: 'command',
        language,
        action,
        reply: null,
        note: 'Command is executed locally by the authorised client executor; the server does not perform local UI actions.'
      };
    }

    const ctx = buildContext({
      message,
      history: payload.history,
      memory: payload.memory,
      language
    });
    const out = await providerManager.complete({
      messages: ctx.messages,
      system: ctx.system,
      temperature: payload.temperature,
      maxTokens: payload.maxTokens
    });
    logger.info('chat.answered', {
      provider: out.provider, model: out.model, language,
      historyTurns: ctx.messages.length - 1, recalled: ctx.recalledCount,
      ms: Date.now() - started
    });
    return {
      kind: 'answer',
      language,
      text: out.text,
      provider: out.provider,
      providerLabel: out.providerLabel,
      model: out.model,
      keyIndex: out.keyIndex,
      usage: out.usage,
      attempts: out.attempts
    };
  }

  function tools() {
    return createToolRegistry({ providerStatus: providerManager.status() }).list();
  }

  async function addMemory(text) {
    if (!memoryManager) throw new Error('Memory manager is not configured.');
    return memoryManager.add(text, { approved: true });
  }

  return { chat, tools, addMemory };
}

module.exports = { createAIController };
