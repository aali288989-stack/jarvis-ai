'use strict';

const { openAiCompatible } = require('./openaiCompatible');

module.exports = openAiCompatible({
  id: 'openrouter',
  label: 'OpenRouter',
  url: 'https://openrouter.ai/api/v1/chat/completions',
  defaultModel: 'openai/gpt-4o-mini'
});
