'use strict';

const { openAiCompatible } = require('./openaiCompatible');

module.exports = openAiCompatible({
  id: 'grok',
  label: 'Grok (xAI)',
  url: 'https://api.x.ai/v1/chat/completions',
  defaultModel: 'grok-2-latest'
});
